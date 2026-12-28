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
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { OnboardRestaurantDto } from './dto/onboard-restaurant.dto';
import { UpdateRestaurantProfileDto } from './dto/update-restaurant-profile.dto';
import { SetOperatingHoursDto } from './dto/set-operating-hours.dto';
import { UploadDocumentDto } from './dto/upload-document.dto';
import { AddStaffDto, UpdateStaffRoleDto } from './dto/staff-management.dto';
import { CreateTableDto, UpdateTableDto } from './dto/table-management.dto';
import { CreateOutletDto } from './dto/create-outlet.dto';
import {
  OrderStatus,
  RestaurantStatus,
  RestaurantUserRole,
  UserRole,
} from '@prisma/client';

@Injectable()
export class RestaurantsService {
  private readonly logger = new Logger(RestaurantsService.name);
  private readonly tableAlertsMap = new Map<
    string,
    Array<{
      id: string;
      restaurantId: string;
      tableId: string;
      tableNumber: string;
      alertType: 'CALL_WAITER' | 'REQUEST_BILL';
      createdAt: string;
      acknowledged: boolean;
    }>
  >();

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
      where: {
        userId,
        restaurant: {
          status: { not: RestaurantStatus.SUSPENDED },
        },
      },
      include: {
        restaurant: true,
      },
      orderBy: { createdAt: 'asc' },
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
        isDeliveryEnabled: true,
        isDineInEnabled: true,
        isTakeawayEnabled: true,
        labels: true,
        deliveryFeePaise: true,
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
        isDeliveryEnabled: r.isDeliveryEnabled,
        isDineInEnabled: r.isDineInEnabled,
        isTakeawayEnabled: r.isTakeawayEnabled,
        labels: r.labels ?? [],
        maxDeliveryRadiusKm: r.maxDeliveryRadiusKm,
        deliveryFeePaise: r.deliveryFeePaise ?? 0,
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

    const activeDineInOrders = await this.prisma.order.findMany({
      where: {
        restaurantId,
        tableId: { not: null },
        status: {
          in: [
            OrderStatus.PLACED,
            OrderStatus.ACCEPTED,
            OrderStatus.PREPARING,
            OrderStatus.READY_FOR_PICKUP,
          ],
        },
      },
      select: {
        tableId: true,
        orderNumber: true,
      },
    });

    const occupancyByTable = new Map<string, string[]>();
    for (const o of activeDineInOrders) {
      if (!o.tableId) continue;
      const list = occupancyByTable.get(o.tableId) || [];
      list.push(o.orderNumber);
      occupancyByTable.set(o.tableId, list);
    }

    return tables.map((tbl) => {
      const latest = tbl.qrTokens?.[0];
      const isActiveToken = latest && !latest.isRevoked;
      const activeOrderNumbers = occupancyByTable.get(tbl.id) || [];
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
        activeOrdersCount: activeOrderNumbers.length,
        activeOrderNumbers,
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
        isAcceptingOrders:
          dto.isAcceptingOrders !== undefined ? dto.isAcceptingOrders : undefined,
        isDeliveryEnabled: dto.isDeliveryEnabled !== undefined ? dto.isDeliveryEnabled : undefined,
        isDineInEnabled:
          dto.isDineInEnabled !== undefined ? dto.isDineInEnabled : undefined,
        isTakeawayEnabled:
          dto.isTakeawayEnabled !== undefined ? dto.isTakeawayEnabled : undefined,
        labels: dto.labels !== undefined ? dto.labels : undefined,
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
    let targetUser = await this.prisma.user.findFirst({
      where: {
        OR: [{ email: identifier.toLowerCase() }, { phone: identifier }],
      },
    });

    if (!targetUser) {
      if (!dto.password) {
        throw new NotFoundException(
          `No user account found matching "${identifier}". Provide a password to create a new outlet manager login.`,
        );
      }
      const isEmail = identifier.includes('@');
      const passwordHash = await bcrypt.hash(dto.password, 10);
      targetUser = await this.prisma.user.create({
        data: {
          email: isEmail ? identifier.toLowerCase() : null,
          phone: isEmail ? (dto.phone?.trim() || null) : identifier,
          passwordHash,
          role: UserRole.RESTAURANT_OWNER,
          emailVerified: isEmail,
          phoneVerified: !isEmail,
          profile: {
            create: {
              firstName: dto.firstName?.trim() || 'Outlet',
              lastName: dto.lastName?.trim() || 'Manager',
            },
          },
        },
      });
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

  async getOwnerOverview(userId: string) {
    const ownedMemberships = await this.prisma.restaurantUser.findMany({
      where: {
        userId,
        role: RestaurantUserRole.OWNER,
        restaurant: {
          status: { not: RestaurantStatus.SUSPENDED },
        },
      },
      include: {
        restaurant: {
          include: {
            staff: {
              include: {
                user: {
                  select: {
                    id: true,
                    email: true,
                    phone: true,
                    profile: {
                      select: { firstName: true, lastName: true },
                    },
                  },
                },
              },
            },
            _count: {
              select: {
                menuItems: true,
                tables: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    const restaurantIds = ownedMemberships.map((m) => m.restaurantId);
    if (restaurantIds.length === 0) {
      return {
        overall: {
          totalOutlets: 0,
          openOutlets: 0,
          totalOrders: 0,
          activeOrders: 0,
          completedOrders: 0,
          totalRevenue: 0,
          todayOrders: 0,
          todayRevenue: 0,
        },
        outlets: [],
        recentOrders: [],
      };
    }

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const activeStatuses: OrderStatus[] = [
      OrderStatus.PLACED,
      OrderStatus.ACCEPTED,
      OrderStatus.PREPARING,
      OrderStatus.READY_FOR_PICKUP,
      OrderStatus.OUT_FOR_DELIVERY,
    ];

    const allOrders = await this.prisma.order.findMany({
      where: { restaurantId: { in: restaurantIds } },
      select: {
        id: true,
        orderNumber: true,
        restaurantId: true,
        status: true,
        fulfilmentType: true,
        totalAmountPaise: true,
        pickupCode: true,
        createdAt: true,
        user: {
          select: {
            email: true,
            profile: { select: { firstName: true, lastName: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const restaurantNameMap = new Map(
      ownedMemberships.map((m) => [m.restaurant.id, m.restaurant.name]),
    );

    const excludedStatuses: OrderStatus[] = [
      OrderStatus.CANCELLED_BY_CUSTOMER,
      OrderStatus.REJECTED,
      OrderStatus.EXPIRED,
    ];
    const completedStatuses: OrderStatus[] = [
      OrderStatus.FULFILLED,
      OrderStatus.SERVED,
    ];

    const outlets = ownedMemberships.map((m) => {
      const r = m.restaurant;
      const rOrders = allOrders.filter((o) => o.restaurantId === r.id);
      const nonCancelled = rOrders.filter((o) => !excludedStatuses.includes(o.status));
      const activeOrders = rOrders.filter((o) => activeStatuses.includes(o.status)).length;
      const completedOrders = rOrders.filter((o) => completedStatuses.includes(o.status)).length;
      const totalRevenue = nonCancelled.reduce((sum, o) => sum + (o.totalAmountPaise || 0) / 100, 0);
      const todayNonCancelled = nonCancelled.filter((o) => o.createdAt >= startOfToday);
      const todayOrders = rOrders.filter((o) => o.createdAt >= startOfToday).length;
      const todayRevenue = todayNonCancelled.reduce((sum, o) => sum + (o.totalAmountPaise || 0) / 100, 0);

      return {
        id: r.id,
        name: r.name,
        city: r.city,
        addressLine1: r.addressLine1,
        phone: r.phone,
        email: r.email,
        status: r.status,
        isActive: r.isActive,
        isAcceptingOrders: r.isAcceptingOrders,
        isDeliveryEnabled: r.isDeliveryEnabled,
        isDineInEnabled: r.isDineInEnabled,
        isTakeawayEnabled: r.isTakeawayEnabled,
        labels: r.labels || [],
        menuItemsCount: r._count.menuItems,
        tablesCount: r._count.tables,
        totalOrders: rOrders.length,
        activeOrders,
        completedOrders,
        totalRevenue,
        todayOrders,
        todayRevenue,
        staff: r.staff.map((s) => ({
          id: s.id,
          userId: s.userId,
          role: s.role,
          email: s.user.email,
          phone: s.user.phone,
          firstName: s.user.profile?.firstName || '',
          lastName: s.user.profile?.lastName || '',
        })),
      };
    });

    const overall = outlets.reduce(
      (acc, o) => ({
        totalOutlets: acc.totalOutlets + 1,
        openOutlets: acc.openOutlets + (o.isAcceptingOrders ? 1 : 0),
        totalOrders: acc.totalOrders + o.totalOrders,
        activeOrders: acc.activeOrders + o.activeOrders,
        completedOrders: acc.completedOrders + o.completedOrders,
        totalRevenue: acc.totalRevenue + o.totalRevenue,
        todayOrders: acc.todayOrders + o.todayOrders,
        todayRevenue: acc.todayRevenue + o.todayRevenue,
      }),
      {
        totalOutlets: 0,
        openOutlets: 0,
        totalOrders: 0,
        activeOrders: 0,
        completedOrders: 0,
        totalRevenue: 0,
        todayOrders: 0,
        todayRevenue: 0,
      },
    );

    const recentOrders = allOrders.slice(0, 25).map((o) => {
      const firstName = o.user?.profile?.firstName || '';
      const lastName = o.user?.profile?.lastName || '';
      const customerName = `${firstName} ${lastName}`.trim() || o.user?.email || 'Guest';
      return {
        id: o.id,
        orderNumber: o.orderNumber,
        restaurantId: o.restaurantId,
        restaurantName: restaurantNameMap.get(o.restaurantId) || 'Outlet',
        status: o.status,
        fulfilmentType: o.fulfilmentType,
        totalAmount: (o.totalAmountPaise || 0) / 100,
        pickupCode: o.pickupCode,
        customerName,
        createdAt: o.createdAt,
      };
    });

    return { overall, outlets, recentOrders };
  }

  async createOwnerOutlet(userId: string, dto: CreateOutletDto, ipAddress?: string) {
    const ownerUser = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, phone: true, role: true },
    });
    if (!ownerUser) {
      throw new NotFoundException('Owner account not found.');
    }

    const existingOwnership = await this.prisma.restaurantUser.findFirst({
      where: { userId, role: RestaurantUserRole.OWNER },
      include: { restaurant: true },
    });

    if (!existingOwnership && ownerUser.role !== UserRole.RESTAURANT_OWNER && ownerUser.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('Only restaurant owners can add new outlets.');
    }

    const baseSlug = this.slugify(dto.name) || 'outlet';
    let uniqueSlug = baseSlug;
    let counter = 1;
    while (await this.prisma.restaurant.findUnique({ where: { slug: uniqueSlug } })) {
      uniqueSlug = `${baseSlug}-${counter}`;
      counter++;
    }

    const fssai = `BR${Date.now().toString().slice(-10)}${Math.floor(Math.random() * 90 + 10)}`;
    const fallbackPhone = existingOwnership?.restaurant.phone || ownerUser.phone || '+919999999999';
    const fallbackEmail = existingOwnership?.restaurant.email || ownerUser.email;

    const createdOutlet = await this.prisma.$transaction(async (tx) => {
      const restaurant = await tx.restaurant.create({
        data: {
          name: dto.name.trim(),
          slug: uniqueSlug,
          legalName: existingOwnership?.restaurant.legalName || dto.name.trim(),
          fssaiLicenseNumber: fssai,
          phone: (dto.phone || fallbackPhone).trim(),
          email: (dto.email || fallbackEmail).trim(),
          addressLine1: dto.addressLine1.trim(),
          city: (dto.city || existingOwnership?.restaurant.city || 'Bengaluru').trim(),
          state: (dto.state || existingOwnership?.restaurant.state || 'Karnataka').trim(),
          postalCode: (dto.postalCode || existingOwnership?.restaurant.postalCode || '560001').trim(),
          latitude: dto.latitude ?? Number(existingOwnership?.restaurant.latitude || 12.9716),
          longitude: dto.longitude ?? Number(existingOwnership?.restaurant.longitude || 77.5946),
          status: RestaurantStatus.ACTIVE,
          isActive: true,
          isAcceptingOrders: dto.isAcceptingOrders ?? true,
          isDeliveryEnabled: dto.isDeliveryEnabled ?? true,
          isDineInEnabled: dto.isDineInEnabled ?? true,
          isTakeawayEnabled: dto.isTakeawayEnabled ?? true,
          labels: dto.labels || [],
        },
      });

      await tx.restaurantUser.create({
        data: {
          restaurantId: restaurant.id,
          userId,
          role: RestaurantUserRole.OWNER,
        },
      });

      if (dto.managerEmail?.trim()) {
        const managerEmail = dto.managerEmail.trim().toLowerCase();
        let managerUser = await tx.user.findUnique({ where: { email: managerEmail } });
        if (!managerUser) {
          if (!dto.managerPassword) {
            throw new BadRequestException(
              `Manager "${managerEmail}" does not exist yet. Provide a password to create their login.`,
            );
          }
          const passwordHash = await bcrypt.hash(dto.managerPassword, 12);
          managerUser = await tx.user.create({
            data: {
              email: managerEmail,
              phone: dto.managerPhone?.trim() || null,
              passwordHash,
              role: UserRole.RESTAURANT_STAFF,
              emailVerified: true,
              profile: {
                create: {
                  firstName: dto.managerFirstName?.trim() || 'Outlet',
                  lastName: dto.managerLastName?.trim() || 'Manager',
                },
              },
            },
          });
        } else if (managerUser.role === UserRole.CUSTOMER) {
          await tx.user.update({
            where: { id: managerUser.id },
            data: { role: UserRole.RESTAURANT_STAFF },
          });
        }

        if (managerUser.id !== userId) {
          await tx.restaurantUser.create({
            data: {
              restaurantId: restaurant.id,
              userId: managerUser.id,
              role: RestaurantUserRole.MANAGER,
            },
          });
        }
      }

      return restaurant;
    });

    await this.auditService.logAction({
      actorId: userId,
      actorRole: UserRole.RESTAURANT_OWNER,
      action: 'OWNER_OUTLET_CREATED',
      resourceType: 'restaurant',
      resourceId: createdOutlet.id,
      payload: { name: createdOutlet.name, managerEmail: dto.managerEmail },
      ipAddress,
    });

    return createdOutlet;
  }

  async deleteOutlet(restaurantId: string, callerUserId: string, ipAddress?: string) {
    await this.assertStaffRole(restaurantId, callerUserId, [RestaurantUserRole.OWNER]);

    const ownedCount = await this.prisma.restaurantUser.count({
      where: {
        userId: callerUserId,
        role: RestaurantUserRole.OWNER,
        restaurant: { status: { not: RestaurantStatus.SUSPENDED } },
      },
    });

    if (ownedCount <= 1) {
      throw new BadRequestException(
        'Cannot delete your only outlet. Add another outlet before deleting this one.',
      );
    }

    const [ordersCount, settlementsCount] = await Promise.all([
      this.prisma.order.count({ where: { restaurantId } }),
      this.prisma.restaurantSettlement.count({ where: { restaurantId } }),
    ]);

    if (ordersCount === 0 && settlementsCount === 0) {
      await this.prisma.restaurant.delete({ where: { id: restaurantId } });
    } else {
      await this.prisma.$transaction([
        this.prisma.restaurantUser.deleteMany({ where: { restaurantId } }),
        this.prisma.restaurant.update({
          where: { id: restaurantId },
          data: {
            isActive: false,
            isAcceptingOrders: false,
            status: RestaurantStatus.SUSPENDED,
          },
        }),
      ]);
    }

    await this.auditService.logAction({
      actorId: callerUserId,
      actorRole: UserRole.RESTAURANT_OWNER,
      action: 'OWNER_OUTLET_DELETED',
      resourceType: 'restaurant',
      resourceId: restaurantId,
      payload: { archived: ordersCount > 0 || settlementsCount > 0 },
      ipAddress,
    });

    return {
      deleted: true,
      archived: ordersCount > 0 || settlementsCount > 0,
      message:
        ordersCount > 0 || settlementsCount > 0
          ? 'Outlet archived and removed from active dashboards (historical orders preserved).'
          : 'Outlet deleted permanently.',
    };
  }

  async createTableAlert(
    tableId: string,
    payload: {
      restaurantId: string;
      tableNumber?: string;
      alertType: 'CALL_WAITER' | 'REQUEST_BILL';
    },
  ) {
    const table = await this.prisma.restaurantTable.findFirst({
      where: { id: tableId, restaurantId: payload.restaurantId },
      select: { id: true, tableNumber: true, restaurantId: true },
    });
    if (!table) {
      throw new NotFoundException('Table not found for this restaurant.');
    }

    const alert = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      restaurantId: table.restaurantId,
      tableId: table.id,
      tableNumber: payload.tableNumber || table.tableNumber,
      alertType: payload.alertType === 'REQUEST_BILL' ? ('REQUEST_BILL' as const) : ('CALL_WAITER' as const),
      createdAt: new Date().toISOString(),
      acknowledged: false,
    };

    const existing = this.tableAlertsMap.get(table.restaurantId) || [];
    const cutoff = Date.now() - 2 * 60 * 60 * 1000;
    const pruned = existing.filter((a) => !a.acknowledged && new Date(a.createdAt).getTime() >= cutoff);
    pruned.unshift(alert);
    this.tableAlertsMap.set(table.restaurantId, pruned.slice(0, 50));

    return alert;
  }

  async getTableAlerts(restaurantId: string, userId: string) {
    await this.assertStaffRole(restaurantId, userId, [
      RestaurantUserRole.OWNER,
      RestaurantUserRole.MANAGER,
      RestaurantUserRole.KITCHEN_STAFF,
    ]);
    const list = this.tableAlertsMap.get(restaurantId) || [];
    return list.filter((a) => !a.acknowledged);
  }

  async acknowledgeTableAlert(restaurantId: string, alertId: string, userId: string) {
    await this.assertStaffRole(restaurantId, userId, [
      RestaurantUserRole.OWNER,
      RestaurantUserRole.MANAGER,
      RestaurantUserRole.KITCHEN_STAFF,
    ]);
    const list = this.tableAlertsMap.get(restaurantId) || [];
    const updated = list.map((a) => (a.id === alertId ? { ...a, acknowledged: true } : a));
    this.tableAlertsMap.set(restaurantId, updated);
    return { acknowledged: true };
  }
}

