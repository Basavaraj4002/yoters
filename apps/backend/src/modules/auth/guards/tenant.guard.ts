import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class TenantGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException('User identity not established');
    }

    // Platform Admins and Super Admins bypass tenant isolation
    if (user.role === UserRole.ADMIN || user.role === UserRole.SUPER_ADMIN) {
      return true;
    }

    const restaurantId =
      request.params?.id ||
      request.params?.restaurantId ||
      request.body?.restaurantId ||
      request.query?.restaurantId;

    if (!restaurantId) {
      // If endpoint is not restaurant-scoped, allow through
      return true;
    }

    // Check if user has an active role in this restaurant
    const membership = await this.prisma.restaurantUser.findUnique({
      where: {
        restaurantId_userId: {
          restaurantId,
          userId: user.id,
        },
      },
    });

    if (!membership) {
      throw new ForbiddenException('Tenant access denied: You do not have permissions for this restaurant');
    }

    // Attach restaurant membership to request context for downstream role checks
    request.restaurantMembership = membership;
    return true;
  }
}

