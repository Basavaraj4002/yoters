import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import * as request from 'supertest';

process.env.DATABASE_URL = 'postgresql://postgres:1234@localhost:5432/yoters?schema=public';
process.env.JWT_SECRET = 'test_jwt_secret_must_be_minimum_32_characters_long';
process.env.QR_SIGNING_SECRET = 'test_qr_secret_key_minimum_32_characters';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/modules/database/prisma.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { LoggingInterceptor } from '../src/common/interceptors/logging.interceptor';
import { TransformInterceptor } from '../src/common/interceptors/transform.interceptor';

describe('Health & Technical Foundation (E2E)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue({
        $connect: jest.fn().mockResolvedValue(undefined),
        $disconnect: jest.fn().mockResolvedValue(undefined),
        isHealthy: jest.fn().mockResolvedValue({ isHealthy: true, latencyMs: 2 }),
      })
      .compile();

    app = moduleFixture.createNestApplication();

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
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/health -> returns 200 with standard response envelope and system status', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.statusCode).toBe(200);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.checks.database.status).toBe('up');
    expect(res.body.data.uptimeSeconds).toBeGreaterThanOrEqual(0);
    expect(res.body.timestamp).toBeDefined();
  });

  it('GET /api/v1/health/liveness -> returns 200 with process up indicator', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health/liveness').expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('up');
    expect(res.body.data.timestamp).toBeDefined();
  });

  it('GET /api/v1/health/readiness -> returns 200 ready when database is connected', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health/readiness').expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ready');
    expect(res.body.data.database).toBe('connected');
  });

  it('GET /api/v1/non-existent-route -> returns 404 handled by AllExceptionsFilter with correlation ID', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/non-existent-route').expect(404);

    expect(res.body.success).toBe(false);
    expect(res.body.statusCode).toBe(404);
    expect(res.body.errorCode).toBe('Not Found');
    expect(res.body.correlationId).toBeDefined();
    expect(res.body.timestamp).toBeDefined();
  });
});
