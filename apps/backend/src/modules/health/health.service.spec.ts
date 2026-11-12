import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { HealthService } from './health.service';
import { PrismaService } from '../database/prisma.service';

describe('HealthService', () => {
  let service: HealthService;
  let prismaService: PrismaService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HealthService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, defaultValue?: any) => {
              if (key === 'appName') return 'YOTERS Test API';
              if (key === 'environment') return 'test';
              return defaultValue;
            }),
          },
        },
        {
          provide: PrismaService,
          useValue: {
            isHealthy: jest.fn().mockResolvedValue({ isHealthy: true, latencyMs: 2 }),
          },
        },
      ],
    }).compile();

    service = module.get<HealthService>(HealthService);
    prismaService = module.get<PrismaService>(PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should return system health status when database is healthy', async () => {
    const health = await service.getHealthStatus();
    expect(health.status).toBe('ok');
    expect(health.service).toBe('YOTERS Test API');
    expect(health.environment).toBe('test');
    expect(health.checks.database.status).toBe('up');
    expect(health.checks.database.latencyMs).toBe(2);
  });

  it('should return degraded health status when database is unhealthy', async () => {
    jest.spyOn(prismaService, 'isHealthy').mockResolvedValueOnce({
      isHealthy: false,
      error: 'Connection refused',
    });

    const health = await service.getHealthStatus();
    expect(health.status).toBe('degraded');
    expect(health.checks.database.status).toBe('down');
    expect(health.checks.database.error).toBe('Connection refused');
  });

  it('should return liveness status', () => {
    const liveness = service.getLiveness();
    expect(liveness.status).toBe('up');
    expect(liveness.timestamp).toBeDefined();
  });

  it('should return readiness status', async () => {
    const readiness = await service.getReadiness();
    expect(readiness.status).toBe('ready');
    expect(readiness.database).toBe('connected');
  });
});

