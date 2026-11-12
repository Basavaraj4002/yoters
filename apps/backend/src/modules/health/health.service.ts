import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class HealthService {
  private readonly startTime = Date.now();

  constructor(
    private readonly configService: ConfigService,
    private readonly prismaService: PrismaService,
  ) {}

  async getHealthStatus() {
    const dbHealth = await this.prismaService.isHealthy();
    const memory = process.memoryUsage();

    const isSystemHealthy = dbHealth.isHealthy;

    return {
      status: isSystemHealthy ? 'ok' : 'degraded',
      service: this.configService.get<string>('appName', 'YOTERS Backend API'),
      version: '1.0.0',
      environment: this.configService.get<string>('environment', 'development'),
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor((Date.now() - this.startTime) / 1000),
      checks: {
        database: {
          status: dbHealth.isHealthy ? 'up' : 'down',
          latencyMs: dbHealth.latencyMs,
          ...(dbHealth.error ? { error: dbHealth.error } : {}),
        },
        memory: {
          rssMb: Math.round(memory.rss / (1024 * 1024)),
          heapUsedMb: Math.round(memory.heapUsed / (1024 * 1024)),
        },
      },
    };
  }

  getLiveness() {
    return {
      status: 'up',
      timestamp: new Date().toISOString(),
    };
  }

  async getReadiness() {
    const dbHealth = await this.prismaService.isHealthy();
    return {
      status: dbHealth.isHealthy ? 'ready' : 'not_ready',
      database: dbHealth.isHealthy ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString(),
    };
  }
}

