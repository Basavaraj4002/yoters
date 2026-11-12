import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ApproveRestaurantDto, SuspendRestaurantDto } from './dto/admin-actions.dto';
import { RestaurantStatus, UserRole } from '@prisma/client';

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listRestaurants(status?: RestaurantStatus, search?: string) {
    const where: any = {};

    if (status) {
      where.status = status;
    }

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { legalName: { contains: search, mode: 'insensitive' } },
        { fssaiLicenseNumber: { contains: search } },
      ];
    }

    return this.prisma.restaurant.findMany({
      where,
      include: {
        staff: {
          where: { role: 'OWNER' },
          include: {
            user: {
              select: {
                id: true,
                email: true,
                phone: true,
                profile: true,
              },
            },
          },
        },
        _count: {
          select: {
            orders: true,
            menuItems: true,
            documents: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getRestaurantDetails(restaurantId: string) {
    const restaurant = await this.prisma.restaurant.findUnique({
      where: { id: restaurantId },
      include: {
        documents: true,
        operatingHours: true,
        staff: {
          include: {
            user: {
              select: {
                id: true,
                email: true,
                phone: true,
                role: true,
                profile: true,
              },
            },
          },
        },
      },
    });

    if (!restaurant) {
      throw new NotFoundException('Restaurant not found');
    }

    return restaurant;
  }

  async approveRestaurant(
    restaurantId: string,
    adminUserId: string,
    dto: ApproveRestaurantDto,
    ipAddress?: string,
  ) {
    const restaurant = await this.prisma.restaurant.findUnique({ where: { id: restaurantId } });
    if (!restaurant) {
      throw new NotFoundException('Restaurant not found');
    }

    const updated = await this.prisma.restaurant.update({
      where: { id: restaurantId },
      data: {
        status: RestaurantStatus.VERIFIED,
        isActive: true,
        isAcceptingOrders: true,
        commissionRatePercentage: dto.commissionRatePercentage ?? undefined,
      },
    });

    await this.auditService.logAction({
      actorId: adminUserId,
      actorRole: UserRole.ADMIN,
      action: 'ADMIN_APPROVE_RESTAURANT',
      resourceType: 'restaurant',
      resourceId: restaurantId,
      payload: { commission: dto.commissionRatePercentage, notes: dto.notes },
      ipAddress,
    });

    return updated;
  }

  async suspendRestaurant(
    restaurantId: string,
    adminUserId: string,
    dto: SuspendRestaurantDto,
    ipAddress?: string,
  ) {
    const restaurant = await this.prisma.restaurant.findUnique({ where: { id: restaurantId } });
    if (!restaurant) {
      throw new NotFoundException('Restaurant not found');
    }

    const updated = await this.prisma.restaurant.update({
      where: { id: restaurantId },
      data: {
        status: RestaurantStatus.SUSPENDED,
        isActive: false,
        isAcceptingOrders: false,
      },
    });

    await this.auditService.logAction({
      actorId: adminUserId,
      actorRole: UserRole.ADMIN,
      action: 'ADMIN_SUSPEND_RESTAURANT',
      resourceType: 'restaurant',
      resourceId: restaurantId,
      payload: { reason: dto.reason },
      ipAddress,
    });

    return updated;
  }

  async listCustomers(search?: string) {
    const where: any = { role: UserRole.CUSTOMER };

    if (search) {
      where.OR = [
        { email: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search } },
        { profile: { firstName: { contains: search, mode: 'insensitive' } } },
        { profile: { lastName: { contains: search, mode: 'insensitive' } } },
      ];
    }

    return this.prisma.user.findMany({
      where,
      select: {
        id: true,
        phone: true,
        email: true,
        status: true,
        phoneVerified: true,
        emailVerified: true,
        createdAt: true,
        profile: true,
        _count: {
          select: {
            orders: true,
            checkouts: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async getCustomerDetails(customerId: string) {
    const customer = await this.prisma.user.findUnique({
      where: { id: customerId },
      include: {
        profile: true,
        addresses: true,
        orders: {
          take: 10,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            orderNumber: true,
            status: true,
            totalAmountPaise: true,
            createdAt: true,
          },
        },
      },
    });

    if (!customer) {
      throw new NotFoundException('Customer not found');
    }

    return customer;
  }

  async listAuditLogs(action?: string, limit = 50) {
    return this.prisma.auditLog.findMany({
      where: action ? { action } : undefined,
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: {
        actor: {
          select: {
            id: true,
            email: true,
            phone: true,
            role: true,
          },
        },
      },
    });
  }
}

