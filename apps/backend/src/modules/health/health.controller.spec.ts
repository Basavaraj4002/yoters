import { Test, TestingModule } from '@nestjs/testing';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';

describe('HealthController', () => {
  let controller: HealthController;
  let service: HealthService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        {
          provide: HealthService,
          useValue: {
            getHealthStatus: jest.fn().mockResolvedValue({
              status: 'ok',
              service: 'YOTERS Test API',
              checks: { database: { status: 'up' } },
            }),
            getLiveness: jest.fn().mockReturnValue({ status: 'up' }),
            getReadiness: jest.fn().mockResolvedValue({ status: 'ready' }),
          },
        },
      ],
    }).compile();

    controller = module.get<HealthController>(HealthController);
    service = module.get<HealthService>(HealthService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should return health check report', async () => {
    const result = await controller.getHealth();
    expect(result.status).toBe('ok');
    expect(service.getHealthStatus).toHaveBeenCalled();
  });

  it('should return liveness', () => {
    const result = controller.getLiveness();
    expect(result.status).toBe('up');
  });

  it('should return readiness', async () => {
    const result = await controller.getReadiness();
    expect(result.status).toBe('ready');
  });
});

