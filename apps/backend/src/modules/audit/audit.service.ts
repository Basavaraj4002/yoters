import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { UserRole } from '@prisma/client';

export interface CreateAuditLogParams {
  actorId?: string;
  actorRole?: UserRole;
  action: string;
  resourceType: string;
  resourceId?: string;
  payload?: Record<string, any>;
  ipAddress?: string;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async logAction(params: CreateAuditLogParams): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          actorId: params.actorId,
          actorRole: params.actorRole,
          action: params.action,
          resourceType: params.resourceType,
          resourceId: params.resourceId,
          payload: params.payload ?? undefined,
          ipAddress: params.ipAddress,
        },
      });
      this.logger.log(`Audit: [${params.action}] on ${params.resourceType}:${params.resourceId ?? 'N/A'} by ${params.actorId ?? 'system'}`);
    } catch (err) {
      this.logger.error(`Failed to record audit log: ${(err as Error).message}`);
    }
  }
}

