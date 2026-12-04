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
  ) { }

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

  private haversineDistanceKm(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number,
  ): number {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(R * c * 10) / 10;
  }

  async getPublicRestaurants(
    city?: string,
    search?: string,
    lat?: number,
    lng?: number,
    radiusKm?: number,
    page?: number,
    limit?: number,
  ) {
    const where: any = {
      status: { in: [RestaurantStatus.ACTIVE, RestaurantStatus.VERIFIED] },
      isActive: true,
    };

    if (city && city.toLowerCase() !== 'all') {
      where.city = { contains: city, mode: 'insensitive' };
    }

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
        status: true,
        isAcceptingOrders: true,
        maxDeliveryRadiusKm: true,
        categories: {
          where: { isActive: true },
          select: { id: true, name: true },
        },
        menuItems: {
          where: { isActive: true, isAvailable: true },
          select: {
            id: true,
            name: true,
            basePricePaise: true,
            preparationTimeMinutes: true,
            dietaryType: true,
            images: {
              orderBy: { displayOrder: 'asc' },
              take: 1,
              select: { imageUrl: true },
            },
          },
        },
        reviews: {
          where: { status: 'PUBLISHED' },
          select: { rating: true },
        },
      },
      orderBy: { name: 'asc' },
    });

    const mapped = list.map((r) => {
      const prices = r.menuItems.map((m) => m.basePricePaise);
      const prepTimes = r.menuItems.map((m) => m.preparationTimeMinutes);
      const ratings = r.reviews.map((rev) => rev.rating);
      const firstImg = r.menuItems
        .flatMap((m) => m.images)
        .find((img) => img.imageUrl)?.imageUrl ?? null;

      const hasVeg = r.menuItems.some(
        (m) => m.dietaryType === 'VEG' || m.dietaryType === 'VEGAN',
      );
      const hasNonVeg = r.menuItems.some(
        (m) => m.dietaryType === 'NON_VEG' || m.dietaryType === 'EGG',
      );
      const isPureVeg = r.menuItems.length > 0 && !hasNonVeg;

      const featured = r.menuItems.find((m) => m.images.length > 0) ?? r.menuItems[0];
      const featuredItem = featured
        ? {
            id: featured.id,
            name: featured.name,
            basePricePaise: featured.basePricePaise,
            dietaryType: featured.dietaryType,
            imageUrl: featured.images[0]?.imageUrl ?? null,
          }
        : null;

      const restLat = r.latitude != null ? Number(r.latitude) : null;
      const restLng = r.longitude != null ? Number(r.longitude) : null;
      const distanceKm =
        lat !== undefined &&
        lng !== undefined &&
        restLat !== null &&
        restLng !== null
          ? this.haversineDistanceKm(lat, lng, restLat, restLng)
          : null;

      return {
        id: r.id,
        name: r.name,
        slug: r.slug,
        phone: r.phone,
        email: r.email,
        addressLine1: r.addressLine1,
        city: r.city,
        state: r.state,
        postalCode: r.postalCode,
        latitude: r.latitude,
        longitude: r.longitude,
        status: r.status,
        isAcceptingOrders: r.isAcceptingOrders,
        maxDeliveryRadiusKm: r.maxDeliveryRadiusKm,
        categories: r.categories,
        isOpen: r.isAcceptingOrders,
        cuisines: r.categories.map((c) => c.name),
        menuItemNames: r.menuItems.map((m) => m.name),
        bannerUrl: firstImg,
        featuredItem,
        distanceKm,
        rating:
          ratings.length > 0
            ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10
            : null,
        reviewCount: ratings.length,
        minPricePaise: prices.length > 0 ? Math.min(...prices) : null,
        avgPrepMinutes:
          prepTimes.length > 0
            ? Math.round(prepTimes.reduce((a, b) => a + b, 0) / prepTimes.length)
            : null,
        itemCount: r.menuItems.length,
        hasVeg,
        hasNonVeg,
        isPureVeg,
      };
    });

    let finalResults = mapped;
    if (lat !== undefined && lng !== undefined) {
      const maxRadius = radiusKm ?? 15;
      finalResults = mapped
        .filter((r) => {
          if (r.distanceKm === null) return false;
          const restMax = r.maxDeliveryRadiusKm != null ? Number(r.maxDeliveryRadiusKm) : maxRadius;
          return r.distanceKm <= Math.min(maxRadius, restMax);
        })
        .sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));
    }

    if (page !== undefined || limit !== undefined) {
      const safePage = Math.max(1, Math.floor(page ?? 1));
      const safeLimit = Math.min(50, Math.max(1, Math.floor(limit ?? 10)));
      const total = finalResults.length;
      const start = (safePage - 1) * safeLimit;
      const data = finalResults.slice(start, start + safeLimit);
      const totalPages = Math.max(1, Math.ceil(total / safeLimit));
      return {
        data,
        meta: {
          total,
          page: safePage,
          limit: safeLimit,
          totalPages,
          hasMore: start + data.length < total,
        },
      };
    }

    return finalResults;
  }

  async getRestaurantTables(restaurantId: string) {
    const tables = await this.prisma.restaurantTable.findMany({
      where: { restaurantId, isActive: true },
      include: {
        qrTokens: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { tableNumber: 'asc' },
    });

    return tables.map((tbl) => {
      const latest = tbl.qrTokens?.[0];
      const isActiveToken = latest && !latest.isRevoked;
      return {
        id: tbl.id,
        tableId: tbl.id,
        restaurantId: tbl.restaurantId,
        tableNumber: tbl.tableNumber,
        seatingCapacity: tbl.seatingCapacity,
        sectionName: tbl.sectionName,
        isActive: tbl.isActive,
        createdAt: tbl.createdAt,
        updatedAt: tbl.updatedAt,
        hasActiveToken: !!isActiveToken,
        activeTokenHash: isActiveToken ? latest.tokenHash : null,
        generatedAt: latest?.createdAt || null,
      };
    });
  }

  async getAllRestaurantTables(restaurantId: string, userId: string) {
    await this.assertStaffRole(restaurantId, userId, [
      RestaurantUserRole.OWNER,
      RestaurantUserRole.MANAGER,
      RestaurantUserRole.KITCHEN_STAFF,
    ]);

    const tables = await this.prisma.restaurantTable.findMany({
      where: { restaurantId },
      include: {
        qrTokens: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { tableNumber: 'asc' },
    });

    return tables.map((tbl) => {
      const latest = tbl.qrTokens?.[0];
      const isActiveToken = latest && !latest.isRevoked;
      return {
        id: tbl.id,
        tableId: tbl.id,
        restaurantId: tbl.restaurantId,
        tableNumber: tbl.tableNumber,
        seatingCapacity: tbl.seatingCapacity,
        sectionName: tbl.sectionName,
        isActive: tbl.isActive,
        createdAt: tbl.createdAt,
        updatedAt: tbl.updatedAt,
        hasActiveToken: !!isActiveToken,
        activeTokenHash: isActiveToken ? latest.tokenHash : null,
        generatedAt: latest?.createdAt || null,
      };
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

