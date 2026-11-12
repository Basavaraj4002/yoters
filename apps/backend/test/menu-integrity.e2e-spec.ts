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
import { UserRole, UserStatus, RestaurantStatus, DietaryType } from '@prisma/client';

describe('Menu Integrity & Multi-Tenant Authorization (E2E)', () => {
  let app: INestApplication;
  let jwtService: JwtService;
  let prismaMock: any;

  let restAStaffToken: string;
  let restBStaffToken: string;

  beforeAll(async () => {
    prismaMock = {
      $connect: jest.fn().mockResolvedValue(undefined),
      $disconnect: jest.fn().mockResolvedValue(undefined),
      isHealthy: jest.fn().mockResolvedValue({ isHealthy: true, latencyMs: 2 }),
      user: {
        findUnique: jest.fn((args) => {
          if (args.where.id === 'staff-A') {
            return Promise.resolve({
              id: 'staff-A',
              role: UserRole.RESTAURANT_STAFF,
              status: UserStatus.ACTIVE,
              restaurantUsers: [{ restaurantId: 'rest-A', role: 'KITCHEN_STAFF' }],
            });
          }
          if (args.where.id === 'staff-B') {
            return Promise.resolve({
              id: 'staff-B',
              role: UserRole.RESTAURANT_STAFF,
              status: UserStatus.ACTIVE,
              restaurantUsers: [{ restaurantId: 'rest-B', role: 'KITCHEN_STAFF' }],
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
        findUnique: jest.fn((args) => {
          if (args.where.id === 'rest-A') return Promise.resolve({ id: 'rest-A', name: 'Rest A' });
          if (args.where.id === 'rest-B') return Promise.resolve({ id: 'rest-B', name: 'Rest B' });
          return Promise.resolve(null);
        }),
        findFirst: jest.fn((args) => {
          // Public menu lookup
          return Promise.resolve({
            id: 'rest-A',
            name: 'Namma Bengaluru Tiffin Room',
            slug: 'namma-bengaluru-tiffin-room',
            addressLine1: '100ft Road',
            city: 'Bengaluru',
            latitude: 12.9716,
            longitude: 77.6412,
            isAcceptingOrders: true,
            status: RestaurantStatus.ACTIVE,
            isActive: true,
            operatingHours: [],
            categories: [
              {
                id: 'cat-1',
                name: 'Dosas',
                displayOrder: 1,
                isActive: true,
                items: [
                  {
                    id: 'item-1',
                    name: 'Ghee Roast Dosa',
                    dietaryType: DietaryType.VEG,
                    basePricePaise: 14000,
                    isAvailable: true,
                    isActive: true,
                    images: [],
                  },
                ],
              },
            ],
          });
        }),
      },
      restaurantUser: {
        findUnique: jest.fn((args) => {
          const { restaurantId, userId } = args.where.restaurantId_userId;
          if (restaurantId === 'rest-A' && userId === 'staff-A') {
            return Promise.resolve({ id: 'm-A', restaurantId: 'rest-A', userId: 'staff-A', role: 'KITCHEN_STAFF' });
          }
          if (restaurantId === 'rest-B' && userId === 'staff-B') {
            return Promise.resolve({ id: 'm-B', restaurantId: 'rest-B', userId: 'staff-B', role: 'KITCHEN_STAFF' });
          }
          return Promise.resolve(null);
        }),
      },
      menuItem: {
        findUnique: jest.fn((args) => {
          if (args.where.id === 'item-B') {
            return Promise.resolve({ id: 'item-B', restaurantId: 'rest-B', name: 'Rest B Item' });
          }
          return Promise.resolve(null);
        }),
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

    restAStaffToken = jwtService.sign({ sub: 'staff-A', role: UserRole.RESTAURANT_STAFF, sessionId: 'valid-session' });
    restBStaffToken = jwtService.sign({ sub: 'staff-B', role: UserRole.RESTAURANT_STAFF, sessionId: 'valid-session' });
  });

  afterAll(async () => {
    await app.close();
  });

  describe('Multi-Tenant Cross-Restaurant Isolation', () => {
    it('PATCH /restaurants/rest-B/menu/items/item-B/availability by Rest-A staff -> returns 403 Forbidden', async () => {
      const res = await request(app.getHttpServer())
        .patch('/api/v1/restaurants/rest-B/menu/items/item-B/availability')
        .set('Authorization', `Bearer ${restAStaffToken}`)
        .send({ isAvailable: false })
        .expect(403);

      expect(res.body.success).toBe(false);
      expect(res.body.statusCode).toBe(403);
    });

    it('POST /restaurants/rest-B/menu/categories by Rest-A staff -> returns 403 Forbidden', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/restaurants/rest-B/menu/categories')
        .set('Authorization', `Bearer ${restAStaffToken}`)
        .send({ name: 'Hacked Category' })
        .expect(403);

      expect(res.body.success).toBe(false);
      expect(res.body.statusCode).toBe(403);
    });
  });

  describe('Price Validation Rules', () => {
    it('POST /restaurants/rest-A/menu/items with negative price -> returns 400 Bad Request', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/restaurants/rest-A/menu/items')
        .set('Authorization', `Bearer ${restAStaffToken}`)
        .send({
          name: 'Negative Item',
          categoryId: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
          dietaryType: 'VEG',
          basePricePaise: -100, // Invalid negative price
        })
        .expect(400);

      expect(res.body.success).toBe(false);
      expect(res.body.statusCode).toBe(400);
      expect(res.body.errorCode).toBe('VALIDATION_ERROR');
    });
  });

  describe('Customer Public Menu Access', () => {
    it('GET /api/v1/menu/public/namma-bengaluru-tiffin-room without auth -> returns 200 OK with menu catalog', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/menu/public/namma-bengaluru-tiffin-room')
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.restaurant.name).toBe('Namma Bengaluru Tiffin Room');
      expect(res.body.data.menu).toHaveLength(1);
      expect(res.body.data.menu[0].items[0].name).toBe('Ghee Roast Dosa');
    });
  });

  describe('Unauthorized Uploads', () => {
    it('POST /restaurants/rest-A/menu/upload-image without auth token -> returns 401 Unauthorized', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/restaurants/rest-A/menu/upload-image')
        .expect(401);

      expect(res.body.success).toBe(false);
      expect(res.body.statusCode).toBe(401);
    });
  });
});

