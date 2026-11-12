import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { HealthService } from './health.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @ApiOperation({ summary: 'Comprehensive system health check' })
  @ApiResponse({ status: 200, description: 'Health check report' })
  async getHealth() {
    return this.healthService.getHealthStatus();
  }

  @Get('liveness')
  @ApiOperation({ summary: 'Kubernetes/container liveness probe' })
  @ApiResponse({ status: 200, description: 'Service process is alive' })
  getLiveness() {
    return this.healthService.getLiveness();
  }

  @Get('readiness')
  @ApiOperation({ summary: 'Kubernetes/container readiness probe' })
  @ApiResponse({ status: 200, description: 'Service and database ready for traffic' })
  async getReadiness() {
    return this.healthService.getReadiness();
  }
}

