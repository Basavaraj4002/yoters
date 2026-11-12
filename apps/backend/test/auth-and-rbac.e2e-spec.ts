import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import * as request from 'supertest';
import { JwtService } from '@nestjs/jwt';

process.env.DATABASE_URL = 'postgresql://postgres:1234@localhost:5432/yoters?schema=public';
process.env.JWT_SECRET = 'test_jwt_secret_must_be_minimum_32_characters_long';
process.env.QR_SIGNING_SECRET = 'test_qr_secret_key_minimum_32_characters';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/modules/database/prisma.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { LoggingInterceptor } from '../src/common/interceptors/logging.interceptor';
import { TransformInterceptor } from '../src/common/interceptors/transform.interceptor';
import { UserRole, UserStatus } from '@prisma/client';

describe('Auth & RBAC Security Controls (E2E)', () => {
  let app: INestApplication;
  let jwtService: JwtService;
  let prismaMock: any;

  let customerToken: string;
  let adminToken: string;
  let restaurantStaffToken: string;

  beforeAll(async () => {
    prismaMock = {
      $connect: jest.fn().mockResolvedValue(undefined),
      $disconnect: jest.fn().mockResolvedValue(undefined),
      isHealthy: jest.fn().mockResolvedValue({ isHealthy: true, latencyMs: 2 }),
      user: {
        findUnique: jest.fn((args) => {
          if (args.where.id === 'customer-1') {
            return Promise.resolve({
              id: 'customer-1',
              phone: '+919876543210',
              email: 'customer@example.com',
              role: UserRole.CUSTOMER,
              status: UserStatus.ACTIVE,
              profile: { firstName: 'Customer', lastName: 'User' },
              restaurantUsers: [],
            });
          }
          if (args.where.id === 'admin-1') {
            return Promise.resolve({
              id: 'admin-1',
              phone: '+919999900000',
              email: 'admin@yoters.com',
              role: UserRole.ADMIN,
              status: UserStatus.ACTIVE,
              profile: { firstName: 'Admin', lastName: 'User' },
              restaurantUsers: [],
            });
          }
          if (args.where.id === 'staff-1') {
            return Promise.resolve({
              id: 'staff-1',
              phone: '+918888800000',
              email: 'staff@example.com',
              role: UserRole.RESTAURANT_STAFF,
              status: UserStatus.ACTIVE,
              profile: { firstName: 'Staff', lastName: 'User' },
              restaurantUsers: [{ restaurantId: 'rest-A', role: 'KITCHEN_STAFF' }],
            });
          }
          return Promise.resolve(null);
        }),
      },
      userSession: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'valid-session',
          isRevoked: false,
          expiresAt: new Date(Date.now() + 86400000),
        }),
      },
      restaurant: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn().mockResolvedValue({ id: 'rest-A', name: 'Rest A' }),
      },
      restaurantUser: {
        findUnique: jest.fn((args) => {
          if (args.where.restaurantId_userId.userId === 'staff-1' && args.where.restaurantId_userId.restaurantId === 'rest-A') {
            return Promise.resolve({
              id: 'mem-1',
              restaurantId: 'rest-A',
              userId: 'staff-1',
              role: 'KITCHEN_STAFF',
            });
          }
          return Promise.resolve(null);
        }),
      },
      userVerification: {
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn().mockResolvedValue({ id: 'ver-1' }),
      },
    };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .compile();

    app = moduleFixture.createNestApplication();
    jwtService = moduleFixture.get<JwtService>(JwtService);

    app.setGlobalPrefix('api');
    app.enableVersioning({
      type: VersioningType.URI,
      defaultVersion: '1',
    });

    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    app.useGlobalInterceptors(new LoggingInterceptor(), new TransformInterceptor());

    await app.init();

    customerToken = jwtService.sign({ sub: 'customer-1', role: UserRole.CUSTOMER, sessionId: 'valid-session' });
    adminToken = jwtService.sign({ sub: 'admin-1', role: UserRole.ADMIN, sessionId: 'valid-session' });
    restaurantStaffToken = jwtService.sign({ sub: 'staff-1', role: UserRole.RESTAURANT_STAFF, sessionId: 'valid-session' });
  });

  afterAll(async () => {
    await app.close();
  });

  describe('Authentication Enforcement', () => {
    it('GET /api/v1/users/me without Bearer token -> returns 401 Unauthorized', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/users/me').expect(401);

      expect(res.body.success).toBe(false);
      expect(res.body.statusCode).toBe(401);
    });

    it('GET /api/v1/users/me with valid Bearer token -> returns 200 with user profile', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/users/me')
        .set('Authorization', `Bearer ${customerToken}`)
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.id).toBe('customer-1');
      expect(res.body.data.role).toBe(UserRole.CUSTOMER);
    });
  });

  describe('Role-Based Access Control (RBAC)', () => {
    it('GET /api/v1/admin/restaurants with CUSTOMER token -> returns 403 Forbidden', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/admin/restaurants')
        .set('Authorization', `Bearer ${customerToken}`)
        .expect(403);

      expect(res.body.success).toBe(false);
      expect(res.body.statusCode).toBe(403);
    });

    it('GET /api/v1/admin/restaurants with ADMIN token -> returns 200 OK', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/admin/restaurants')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body.success).toBe(true);
    });
  });

  describe('Multi-Tenant Restaurant Scoping (TenantGuard)', () => {
    it('GET /api/v1/restaurants/rest-B/staff with staff of Rest-A -> returns 403 Forbidden (cross-tenant rejected)', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/restaurants/rest-B/staff')
        .set('Authorization', `Bearer ${restaurantStaffToken}`)
        .expect(403);

      expect(res.body.success).toBe(false);
      expect(res.body.statusCode).toBe(403);
    });

    it('GET /api/v1/restaurants/rest-A/staff with staff of Rest-A -> allows through TenantGuard', async () => {
      prismaMock.restaurantUser.findMany = jest.fn().mockResolvedValue([]);

      const res = await request(app.getHttpServer())
        .get('/api/v1/restaurants/rest-A/staff')
        .set('Authorization', `Bearer ${restaurantStaffToken}`)
        .expect(200);

      expect(res.body.success).toBe(true);
    });
  });
});

