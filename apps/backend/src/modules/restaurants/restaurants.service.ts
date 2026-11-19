import {
  Injectable,
  ConflictException,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Logger,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { OnboardRestaurantDto } from './dto/onboard-restaurant.dto';
import { UpdateRestaurantProfileDto } from './dto/update-restaurant-profile.dto';
import { SetOperatingHoursDto } from './dto/set-operating-hours.dto';
import { UploadDocumentDto } from './dto/upload-document.dto';
import { AddStaffDto, UpdateStaffRoleDto } from './dto/staff-management.dto';
import { CreateTableDto, UpdateTableDto } from './dto/table-management.dto';
import {
  RestaurantStatus,
  RestaurantUserRole,
  UserRole,
} from '@prisma/client';

@Injectable()
export class RestaurantsService {
  private readonly logger = new Logger(RestaurantsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    @Optional()
    private readonly configService?: ConfigService,
  ) {}

  private slugify(text: string): string {
    return text
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  async onboardRestaurant(userId: string, dto: OnboardRestaurantDto, ipAddress?: string) {
    const existingFssai = await this.prisma.restaurant.findUnique({
      where: { fssaiLicenseNumber: dto.fssaiLicenseNumber },
    });

    if (existingFssai) {
      throw new ConflictException('A restaurant with this FSSAI license number is already registered.');
    }

    let baseSlug = this.slugify(dto.name);
    let uniqueSlug = baseSlug;
    let counter = 1;

    while (await this.prisma.restaurant.findUnique({ where: { slug: uniqueSlug } })) {
      uniqueSlug = `${baseSlug}-${counter}`;
      counter++;
    }

    const restaurant = await this.prisma.$transaction(async (tx) => {
      const createdRestaurant = await tx.restaurant.create({
        data: {
          name: dto.name,
          slug: uniqueSlug,
          legalName: dto.legalName,
          fssaiLicenseNumber: dto.fssaiLicenseNumber,
          gstin: dto.gstin,
          phone: dto.phone,
          email: dto.email,
          addressLine1: dto.addressLine1,
          addressLine2: dto.addressLine2,
          city: dto.city,
          state: dto.state,
          postalCode: dto.postalCode,
          latitude: dto.latitude,
          longitude: dto.longitude,
          status: RestaurantStatus.SUBMITTED,
          isActive: false,
          isAcceptingOrders: false,
        },
      });

      // Link owner
      await tx.restaurantUser.create({
        data: {
          restaurantId: createdRestaurant.id,
          userId,
          role: RestaurantUserRole.OWNER,
        },
      });

      // Upgrade user role if currently CUSTOMER
      const user = await tx.user.findUnique({ where: { id: userId } });
      if (user && user.role === UserRole.CUSTOMER) {
        await tx.user.update({
          where: { id: userId },
          data: { role: UserRole.RESTAURANT_OWNER },
        });
      }

      return createdRestaurant;
    });

    await this.auditService.logAction({
      actorId: userId,
      actorRole: UserRole.RESTAURANT_OWNER,
      action: 'RESTAURANT_ONBOARD_SUBMITTED',
      resourceType: 'restaurant',
      resourceId: restaurant.id,
      payload: { name: restaurant.name, fssai: restaurant.fssaiLicenseNumber },
      ipAddress,
    });

    return restaurant;
  }

  async getMyRestaurants(userId: string) {
    const memberships = await this.prisma.restaurantUser.findMany({
      where: { userId },
      include: {
        restaurant: true,
      },
    });

    return memberships.map((m) => ({
      ...m.restaurant,
      role: m.role,
    }));
  }

  async getRestaurantById(restaurantId: string) {
    const restaurant = await this.prisma.restaurant.findUnique({
      where: { id: restaurantId },
      include: {
        operatingHours: true,
        documents: {
          select: {
            id: true,
            type: true,
            fileName: true,
            status: true,
            rejectionReason: true,
            createdAt: true,
          },
        },
        tables: true,
      },
    });

    if (!restaurant) {
      throw new NotFoundException('Restaurant not found');
    }

    return restaurant;
  }

  async getPublicRestaurants(city = 'Bengaluru', search?: string) {
    const where: any = {
      status: { in: [RestaurantStatus.ACTIVE, RestaurantStatus.VERIFIED] },
      isActive: true,
      city: { equals: city, mode: 'insensitive' },
    };

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { legalName: { contains: search, mode: 'insensitive' } },
      ];
    }

    const list = await this.prisma.restaurant.findMany({
      where,
      select: {
        id: true,
        name: true,
        slug: true,
        phone: true,
        email: true,
        addressLine1: true,
        city: true,
        state: true,
        postalCode: true,
        latitude: true,
        longitude: true,
        isAcceptingOrders: true,
        maxDeliveryRadiusKm: true,
        categories: {
          where: { isActive: true },
          select: { id: true, name: true },
        },
      },
      orderBy: { name: 'asc' },
    });

    return list.map((r) => ({
      ...r,
      isOpen: r.isAcceptingOrders,
      cuisines: r.categories.map((c) => c.name),
    }));
  }

  async getRestaurantTables(restaurantId: string) {
    return this.prisma.restaurantTable.findMany({
      where: { restaurantId, isActive: true },
      orderBy: { tableNumber: 'asc' },
    });
  }

  async getAllRestaurantTables(restaurantId: string, userId: string) {
    await this.assertStaffRole(restaurantId, userId, [
      RestaurantUserRole.OWNER,
      RestaurantUserRole.MANAGER,
      RestaurantUserRole.KITCHEN_STAFF,
    ]);

    return this.prisma.restaurantTable.findMany({
      where: { restaurantId },
      include: {
        qrTokens: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { tableNumber: 'asc' },
    });
  }

  async createTable(restaurantId: string, userId: string, dto: CreateTableDto, ipAddress?: string) {
    await this.assertStaffRole(restaurantId, userId, [RestaurantUserRole.OWNER, RestaurantUserRole.MANAGER]);

    const tableNumber = dto.tableNumber.trim();
    const existing = await this.prisma.restaurantTable.findUnique({
      where: {
        restaurantId_tableNumber: {
          restaurantId,
          tableNumber,
        },
      },
    });

    if (existing) {
      throw new ConflictException(`Table with number "${tableNumber}" already exists for this restaurant`);
    }

    const table = await this.prisma.restaurantTable.create({
      data: {
        restaurantId,
        tableNumber,
        seatingCapacity: dto.seatingCapacity ?? 4,
        sectionName: dto.sectionName?.trim() || null,
        isActive: dto.isActive !== undefined ? dto.isActive : true,
      },
    });

    await this.auditService.logAction({
      actorId: userId,
      action: 'TABLE_CREATED',
      resourceType: 'restaurant_table',
      resourceId: table.id,
      payload: {
        restaurantId,
        tableNumber,
        seatingCapacity: table.seatingCapacity,
        sectionName: table.sectionName,
      },
      ipAddress,
    });

    return table;
  }

  async updateTable(
    restaurantId: string,
    tableId: string,
    userId: string,
    dto: UpdateTableDto,
    ipAddress?: string,
  ) {
    await this.assertStaffRole(restaurantId, userId, [RestaurantUserRole.OWNER, RestaurantUserRole.MANAGER]);

    const table = await this.prisma.restaurantTable.findUnique({
      where: { id: tableId },
    });

    if (!table || table.restaurantId !== restaurantId) {
      throw new NotFoundException('Table not found for this restaurant');
    }

    if (dto.tableNumber && dto.tableNumber.trim() !== table.tableNumber) {
      const newTableNumber = dto.tableNumber.trim();
      const duplicate = await this.prisma.restaurantTable.findUnique({
        where: {
          restaurantId_tableNumber: {
            restaurantId,
            tableNumber: newTableNumber,
          },
        },
      });
      if (duplicate) {
        throw new ConflictException(`Table with number "${newTableNumber}" already exists for this restaurant`);
      }
    }

    const updated = await this.prisma.restaurantTable.update({
      where: { id: tableId },
      data: {
        tableNumber: dto.tableNumber?.trim() ?? undefined,
        seatingCapacity: dto.seatingCapacity ?? undefined,
        sectionName: dto.sectionName !== undefined ? (dto.sectionName ? dto.sectionName.trim() : null) : undefined,
        isActive: dto.isActive !== undefined ? dto.isActive : undefined,
      },
    });

    await this.auditService.logAction({
      actorId: userId,
      action: 'TABLE_UPDATED',
      resourceType: 'restaurant_table',
      resourceId: tableId,
      payload: { restaurantId, changes: dto },
      ipAddress,
    });

    return updated;
  }

  async updateTableStatus(
    restaurantId: string,
    tableId: string,
    userId: string,
    isActive: boolean,
    ipAddress?: string,
  ) {
    await this.assertStaffRole(restaurantId, userId, [RestaurantUserRole.OWNER, RestaurantUserRole.MANAGER]);

    const table = await this.prisma.restaurantTable.findUnique({
      where: { id: tableId },
    });

    if (!table || table.restaurantId !== restaurantId) {
      throw new NotFoundException('Table not found for this restaurant');
    }

    const updated = await this.prisma.restaurantTable.update({
      where: { id: tableId },
      data: { isActive },
    });

    await this.auditService.logAction({
      actorId: userId,
      action: 'TABLE_STATUS_UPDATED',
      resourceType: 'restaurant_table',
      resourceId: tableId,
      payload: { restaurantId, tableNumber: table.tableNumber, isActive },
      ipAddress,
    });

    return updated;
  }

  async deleteTable(
    restaurantId: string,
    tableId: string,
    userId: string,
    ipAddress?: string,
  ) {
    await this.assertStaffRole(restaurantId, userId, [RestaurantUserRole.OWNER, RestaurantUserRole.MANAGER]);

    const table = await this.prisma.restaurantTable.findUnique({
      where: { id: tableId },
    });

    if (!table || table.restaurantId !== restaurantId) {
      throw new NotFoundException('Table not found for this restaurant');
    }

    await this.prisma.restaurantTable.delete({
      where: { id: tableId },
    });

    await this.auditService.logAction({
      actorId: userId,
      action: 'TABLE_DELETED',
      resourceType: 'restaurant_table',
      resourceId: tableId,
      payload: { restaurantId, tableNumber: table.tableNumber },
      ipAddress,
    });

    return { message: `Table ${table.tableNumber} deleted successfully` };
  }

  private async assertStaffRole(restaurantId: string, userId: string, allowedRoles: RestaurantUserRole[]) {
    const membership = await this.prisma.restaurantUser.findUnique({
      where: {
        restaurantId_userId: {
          restaurantId,
          userId,
        },
      },
    });

    if (!membership || !allowedRoles.includes(membership.role)) {
      throw new ForbiddenException(`Insufficient permissions for this restaurant operation. Requires [${allowedRoles.join(', ')}]`);
    }

    return membership;
  }

  async updateProfile(restaurantId: string, userId: string, dto: UpdateRestaurantProfileDto, ipAddress?: string) {
    await this.assertStaffRole(restaurantId, userId, [RestaurantUserRole.OWNER, RestaurantUserRole.MANAGER]);

    const platformMaxRadiusKm = this.configService?.get<number>('delivery.platformMaxRadiusKm') ?? 15.0;
    const maxAllowedFeePaise = this.configService?.get<number>('delivery.maxAllowedFeePaise') ?? 25000;

    if (dto.maxDeliveryRadiusKm !== undefined && dto.maxDeliveryRadiusKm > platformMaxRadiusKm) {
      throw new BadRequestException(
        `Configured delivery radius (${dto.maxDeliveryRadiusKm} km) exceeds the platform maximum allowed radius of ${platformMaxRadiusKm} km`,
      );
    }

    if (dto.deliveryFeePaise !== undefined && dto.deliveryFeePaise > maxAllowedFeePaise) {
      throw new BadRequestException(
        `Configured delivery fee (₹${(dto.deliveryFeePaise / 100).toFixed(2)}) exceeds the platform maximum allowed fee of ₹${(maxAllowedFeePaise / 100).toFixed(2)}`,
      );
    }

    const updated = await this.prisma.restaurant.update({
      where: { id: restaurantId },
      data: {
        name: dto.name ?? undefined,
        phone: dto.phone ?? undefined,
        email: dto.email ?? undefined,
        addressLine1: dto.addressLine1 ?? undefined,
        maxDeliveryRadiusKm: dto.maxDeliveryRadiusKm ?? undefined,
        isDeliveryEnabled: dto.isDeliveryEnabled !== undefined ? dto.isDeliveryEnabled : undefined,
        deliveryFeePaise: dto.deliveryFeePaise !== undefined ? dto.deliveryFeePaise : undefined,
      },
    });

    await this.auditService.logAction({
      actorId: userId,
      action: 'RESTAURANT_PROFILE_UPDATED',
      resourceType: 'restaurant',
      resourceId: restaurantId,
      payload: { changes: dto },
      ipAddress,
    });

    return updated;
  }

  async setOperatingHours(restaurantId: string, userId: string, dto: SetOperatingHoursDto) {
    await this.assertStaffRole(restaurantId, userId, [RestaurantUserRole.OWNER, RestaurantUserRole.MANAGER]);

    // Parse times to DateTime (dummy date 1970-01-01 for Time columns)
    const records = dto.schedules.map((s) => ({
      restaurantId,
      dayOfWeek: s.dayOfWeek,
      openTime: new Date(`1970-01-01T${s.openTime}:00Z`),
      closeTime: new Date(`1970-01-01T${s.closeTime}:00Z`),
      isClosed: s.isClosed,
    }));

    await this.prisma.$transaction(async (tx) => {
      await tx.restaurantHour.deleteMany({ where: { restaurantId } });
      await tx.restaurantHour.createMany({ data: records });
    });

    return { message: 'Operating hours configured successfully' };
  }

  async uploadDocument(restaurantId: string, userId: string, dto: UploadDocumentDto) {
    await this.assertStaffRole(restaurantId, userId, [RestaurantUserRole.OWNER, RestaurantUserRole.MANAGER]);

    const doc = await this.prisma.restaurantDocument.create({
      data: {
        restaurantId,
        type: dto.type,
        fileUrl: dto.fileUrl,
        fileName: dto.fileName,
      },
    });

    return doc;
  }

  async getStaff(restaurantId: string, userId: string) {
    await this.assertStaffRole(restaurantId, userId, [
      RestaurantUserRole.OWNER,
      RestaurantUserRole.MANAGER,
      RestaurantUserRole.KITCHEN_STAFF,
    ]);

    const staff = await this.prisma.restaurantUser.findMany({
      where: { restaurantId },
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
    });

    return staff.map((s) => ({
      id: s.id,
      userId: s.user.id,
      role: s.role,
      name: `${s.user.profile?.firstName || ''} ${s.user.profile?.lastName || ''}`.trim() || 'N/A',
      email: s.user.email,
      phone: s.user.phone,
      joinedAt: s.createdAt,
    }));
  }

  async addStaff(restaurantId: string, callerUserId: string, dto: AddStaffDto, ipAddress?: string) {
    const caller = await this.assertStaffRole(restaurantId, callerUserId, [
      RestaurantUserRole.OWNER,
      RestaurantUserRole.MANAGER,
    ]);

    if (dto.role === RestaurantUserRole.OWNER && caller.role !== RestaurantUserRole.OWNER) {
      throw new ForbiddenException('Only existing owners can appoint new restaurant owners');
    }

    const identifier = dto.userIdentifier.trim();
    const targetUser = await this.prisma.user.findFirst({
      where: {
        OR: [{ email: identifier.toLowerCase() }, { phone: identifier }],
      },
    });

    if (!targetUser) {
      throw new NotFoundException(
        `No user account found matching "${identifier}". The person must register on Yoters first before being assigned as staff.`,
      );
    }

    const existingMembership = await this.prisma.restaurantUser.findUnique({
      where: {
        restaurantId_userId: {
          restaurantId,
          userId: targetUser.id,
        },
      },
    });

    if (existingMembership) {
      throw new ConflictException('User is already registered as staff for this restaurant.');
    }

    const created = await this.prisma.restaurantUser.create({
      data: {
        restaurantId,
        userId: targetUser.id,
        role: dto.role,
      },
    });

    // Upgrade user role if currently CUSTOMER
    if (targetUser.role === UserRole.CUSTOMER) {
      await this.prisma.user.update({
        where: { id: targetUser.id },
        data: { role: UserRole.RESTAURANT_STAFF },
      });
    }

    await this.auditService.logAction({
      actorId: callerUserId,
      action: 'RESTAURANT_STAFF_ADDED',
      resourceType: 'restaurant',
      resourceId: restaurantId,
      payload: { staffUserId: targetUser.id, assignedRole: dto.role },
      ipAddress,
    });

    return created;
  }

  async removeStaff(restaurantId: string, callerUserId: string, targetUserId: string, ipAddress?: string) {
    await this.assertStaffRole(restaurantId, callerUserId, [RestaurantUserRole.OWNER]);

    if (callerUserId === targetUserId) {
      const ownerCount = await this.prisma.restaurantUser.count({
        where: { restaurantId, role: RestaurantUserRole.OWNER },
      });
      if (ownerCount <= 1) {
        throw new BadRequestException('Cannot remove yourself: you are the sole registered owner of this restaurant.');
      }
    }

    const membership = await this.prisma.restaurantUser.findUnique({
      where: {
        restaurantId_userId: {
          restaurantId,
          userId: targetUserId,
        },
      },
    });

    if (!membership) {
      throw new NotFoundException('Staff member not found in this restaurant.');
    }

    await this.prisma.restaurantUser.delete({
      where: {
        restaurantId_userId: {
          restaurantId,
          userId: targetUserId,
        },
      },
    });

    await this.auditService.logAction({
      actorId: callerUserId,
      action: 'RESTAURANT_STAFF_REMOVED',
      resourceType: 'restaurant',
      resourceId: restaurantId,
      payload: { removedUserId: targetUserId },
      ipAddress,
    });

    return { message: 'Staff member removed successfully' };
  }
}

