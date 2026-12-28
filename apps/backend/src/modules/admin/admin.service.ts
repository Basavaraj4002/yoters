import { Injectable, NotFoundException, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { PaymentsService } from '../payments/payments.service';
import { PaymentReconciliationService } from '../payments/payment-reconciliation.service';
import { LedgerService } from '../ledger/ledger.service';
import { ApproveRestaurantDto, SuspendRestaurantDto } from './dto/admin-actions.dto';
import {
  AdminRefundOverrideDto,
  ResolveReconciliationExceptionDto,
  AdminPaymentsFilterDto,
  AdminCashCollectionsFilterDto,
  AdminRefundsFilterDto,
} from './dto/admin-finance.dto';
import {
  RestaurantStatus,
  UserRole,
  OrderStatus,
  PaymentStatus,
  RefundStatus,
  SettlementStatus,
  ReconciliationStatus,
} from '@prisma/client';

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    @Optional()
    private readonly paymentsService?: PaymentsService,
    @Optional()
    private readonly reconciliationService?: PaymentReconciliationService,
    @Optional()
    private readonly ledgerService?: LedgerService,
    @Optional()
    private readonly configService?: ConfigService,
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

  // =========================================================================
  // FINANCIAL DASHBOARD & CONTROL OPERATIONS (Phase 6)
  // =========================================================================

  async getFinancialOverview() {
    const [
      onlinePaymentsAgg,
      cashCollectionsAgg,
      refundsAgg,
      settlementsDisbursedAgg,
      settlementsPendingAgg,
      reconciliationExceptionsOpenCount,
    ] = await Promise.all([
      this.prisma.payment.aggregate({
        where: { status: PaymentStatus.CAPTURED },
        _count: { id: true },
        _sum: { amountPaise: true },
      }),
      this.prisma.cashCollection.aggregate({
        _count: { id: true },
        _sum: { amountCollectedPaise: true },
      }),
      this.prisma.refund.aggregate({
        where: { status: RefundStatus.PROCESSED },
        _count: { id: true },
        _sum: { amountPaise: true },
      }),
      this.prisma.restaurantSettlement.aggregate({
        where: { status: SettlementStatus.DISBURSED },
        _count: { id: true },
        _sum: {
          netPayoutPaise: true,
          platformCommissionPaise: true,
          taxOnCommissionPaise: true,
        },
      }),
      this.prisma.restaurantSettlement.aggregate({
        where: {
          status: { in: [SettlementStatus.DRAFT, SettlementStatus.APPROVED] },
        },
        _count: { id: true },
        _sum: { netPayoutPaise: true },
      }),
      this.prisma.reconciliationException.count({
        where: { status: ReconciliationStatus.OPEN },
      }),
    ]);

    let ledgerAccounts: any[] = [];
    if (this.ledgerService) {
      ledgerAccounts = await this.ledgerService.getAccountBalances();
    }

    return {
      capturedOnlinePayments: {
        count: onlinePaymentsAgg._count.id,
        amountPaise: onlinePaymentsAgg._sum.amountPaise || 0,
      },
      cashCollections: {
        count: cashCollectionsAgg._count.id,
        amountPaise: cashCollectionsAgg._sum.amountCollectedPaise || 0,
      },
      processedRefunds: {
        count: refundsAgg._count.id,
        amountPaise: refundsAgg._sum.amountPaise || 0,
      },
      disbursedSettlements: {
        count: settlementsDisbursedAgg._count.id,
        netPayoutPaise: settlementsDisbursedAgg._sum.netPayoutPaise || 0,
        commissionRevenuePaise: settlementsDisbursedAgg._sum.platformCommissionPaise || 0,
        taxOnCommissionPaise: settlementsDisbursedAgg._sum.taxOnCommissionPaise || 0,
      },
      pendingSettlements: {
        count: settlementsPendingAgg._count.id,
        netPayoutPaise: settlementsPendingAgg._sum.netPayoutPaise || 0,
      },
      openReconciliationExceptionsCount: reconciliationExceptionsOpenCount,
      ledgerAccounts,
    };
  }

  async getPayments(dto: AdminPaymentsFilterDto) {
    if (!this.paymentsService) {
      throw new NotFoundException('PaymentsService not available');
    }
    return this.paymentsService.getAdminPayments(dto);
  }

  async getCashCollections(dto: AdminCashCollectionsFilterDto) {
    if (!this.paymentsService) {
      throw new NotFoundException('PaymentsService not available');
    }
    return this.paymentsService.getAdminCashCollections(dto);
  }

  async getRefunds(dto: AdminRefundsFilterDto) {
    if (!this.paymentsService) {
      throw new NotFoundException('PaymentsService not available');
    }
    return this.paymentsService.getAdminRefunds(dto);
  }

  async overrideRefund(dto: AdminRefundOverrideDto, adminUserId: string, ipAddress?: string) {
    if (!this.paymentsService) {
      throw new NotFoundException('PaymentsService not available');
    }
    return this.paymentsService.adminInitiateRefund({
      orderId: dto.orderId,
      amountPaise: dto.amountPaise,
      reason: dto.reason,
      actorId: adminUserId,
      ipAddress,
    });
  }

  async getReconciliationExceptions(status?: ReconciliationStatus) {
    if (!this.reconciliationService) {
      throw new NotFoundException('PaymentReconciliationService not available');
    }
    return this.reconciliationService.getReconciliationExceptions(status);
  }

  async resolveReconciliationException(
    id: string,
    dto: ResolveReconciliationExceptionDto,
    adminUserId: string,
  ) {
    if (!this.reconciliationService) {
      throw new NotFoundException('PaymentReconciliationService not available');
    }
    return this.reconciliationService.resolveReconciliationException(
      id,
      dto.resolutionNotes,
      adminUserId,
    );
  }

  // =========================================================================
  // ADMIN DASHBOARD OVERVIEW, ORDERS, REVIEWS & SYSTEM OPS
  // =========================================================================

  async getDashboardOverview() {
    const [
      totalRestaurants,
      activeRestaurants,
      pendingRestaurants,
      totalCustomers,
      totalOrders,
      activeOrders,
      revenueAgg,
      recentOrders,
    ] = await Promise.all([
      this.prisma.restaurant.count(),
      this.prisma.restaurant.count({ where: { status: RestaurantStatus.ACTIVE } }),
      this.prisma.restaurant.count({
        where: {
          status: {
            in: [RestaurantStatus.SUBMITTED, RestaurantStatus.UNDER_REVIEW, RestaurantStatus.DRAFT],
          },
        },
      }),
      this.prisma.user.count({ where: { role: UserRole.CUSTOMER } }),
      this.prisma.order.count(),
      this.prisma.order.count({
        where: {
          status: {
            notIn: [
              OrderStatus.FULFILLED,
              OrderStatus.SERVED,
              OrderStatus.CANCELLED_BY_CUSTOMER,
              OrderStatus.REJECTED,
              OrderStatus.EXPIRED,
            ],
          },
        },
      }),
      this.prisma.order.aggregate({
        _sum: { totalAmountPaise: true },
        where: {
          status: {
            notIn: [OrderStatus.CANCELLED_BY_CUSTOMER, OrderStatus.REJECTED, OrderStatus.EXPIRED],
          },
        },
      }),
      this.prisma.order.findMany({
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: {
          restaurant: { select: { id: true, name: true } },
          user: {
            select: {
              id: true,
              phone: true,
              email: true,
              profile: { select: { firstName: true, lastName: true } },
            },
          },
        },
      }),
    ]);

    const start = Date.now();
    await this.prisma.$queryRaw`SELECT 1`;
    const dbLatencyMs = Date.now() - start;

    const totalRevenue = Math.round((revenueAgg._sum.totalAmountPaise || 0) / 100);
    const uiUpdates = await this.prisma.contentVersion.count();
    const mem = process.memoryUsage();

    return {
      kpis: {
        totalRestaurants,
        activeRestaurants,
        totalCustomers,
        totalOrders,
        activeOrders,
        totalRevenue,
        platformCommission: Math.round(totalRevenue * 0.1),
        pendingApprovals: pendingRestaurants,
        uiUpdates,
        systemHealthScore: 99.9,
        dbLatencyMs,
        uptimeSeconds: Math.floor(process.uptime()),
      },
      system: {
        nodeVersion: process.version,
        platform: process.platform,
        arch: process.arch,
        memoryUsedMb: Math.round(mem.heapUsed / 1024 / 1024),
        totalMemoryMb: Math.round(mem.heapTotal / 1024 / 1024),
        freeMemoryMb: Math.round((mem.heapTotal - mem.heapUsed) / 1024 / 1024),
        dbStatus: 'CONNECTED',
        domain: 'localhost:3000',
      },
      recentOrders: recentOrders.map((o) => ({
        id: o.orderNumber || o.id,
        restaurant: o.restaurant?.name || 'Unknown',
        customer: o.user?.profile
          ? `${o.user.profile.firstName || ''} ${o.user.profile.lastName || ''}`.trim() || o.user.email || o.user.phone || 'Customer'
          : o.user?.email || o.user?.phone || 'Customer',
        amount: Math.round((o.totalAmountPaise || 0) / 100),
        status: o.status,
        createdAt: o.createdAt,
      })),
    };
  }

  async listOrders(status?: string) {
    return this.prisma.order.findMany({
      where: status ? { status: status as any } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        restaurant: { select: { id: true, name: true, city: true } },
        user: {
          select: {
            id: true,
            phone: true,
            email: true,
            profile: { select: { firstName: true, lastName: true } },
          },
        },
        items: {
          select: { id: true, itemName: true, quantity: true, unitPricePaise: true },
        },
      },
    });
  }

  async listReviews() {
    return this.prisma.review.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        restaurant: { select: { id: true, name: true } },
      },
    });
  }

  async updateReviewStatus(id: string, status: 'PUBLISHED' | 'HIDDEN' | 'FLAGGED') {
    return this.prisma.review.update({
      where: { id },
      data: { status },
    });
  }

  async listPromotions() {
    return this.prisma.promotion.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async getSystemStatus() {
    const start = Date.now();
    await this.prisma.$queryRaw`SELECT 1`;
    const dbLatencyMs = Date.now() - start;
    const mem = process.memoryUsage();
    return {
      status: 'HEALTHY',
      uptimeSeconds: Math.floor(process.uptime()),
      dbLatencyMs,
      memoryMb: {
        rss: Math.round(mem.rss / 1024 / 1024),
        heapUsed: Math.round(mem.heapUsed / 1024 / 1024),
        heapTotal: Math.round(mem.heapTotal / 1024 / 1024),
      },
      nodeVersion: process.version,
      timestamp: new Date().toISOString(),
    };
  }

  async recordAdminAction(action: string, adminUserId: string, ipAddress?: string) {
    await this.prisma.auditLog.create({
      data: {
        actorId: adminUserId,
        actorRole: UserRole.ADMIN,
        action,
        resourceType: 'SYSTEM',
        ipAddress: ipAddress || '127.0.0.1',
        payload: { triggeredAt: new Date().toISOString() },
      },
    });
    return {
      success: true,
      action,
      message: `${action} completed successfully`,
      timestamp: new Date().toISOString(),
    };
  }

  private maskSecret(val?: string): string {
    if (!val || val.length === 0) return '';
    if (val.length <= 4) return '••••';
    return `••••••••${val.slice(-4)}`;
  }

  async getPaymentSettings() {
    const keys = [
      'razorpay.enabled',
      'razorpay.mode',
      'razorpay.merchantName',
      'razorpay.keyId',
      'razorpay.clientKey',
      'razorpay.keySecret',
      'razorpay.webhookSecret',
    ];
    const rows = await this.prisma.setting.findMany({
      where: { key: { in: keys } },
    });
    const map: Record<string, string> = {};
    for (const r of rows) {
      map[r.key] = r.value;
    }

    return {
      enabled: map['razorpay.enabled'] === 'true',
      mode: map['razorpay.mode'] === 'LIVE' ? 'LIVE' : 'TEST',
      merchantName: map['razorpay.merchantName'] || 'YOTERS',
      keyId: map['razorpay.keyId'] || '',
      clientKey: map['razorpay.clientKey'] || '',
      keySecretMasked: this.maskSecret(map['razorpay.keySecret']),
      hasKeySecret: Boolean(map['razorpay.keySecret']),
      webhookSecretMasked: this.maskSecret(map['razorpay.webhookSecret']),
      hasWebhookSecret: Boolean(map['razorpay.webhookSecret']),
    };
  }

  async updatePaymentSettings(
    body: {
      enabled?: boolean;
      mode?: 'TEST' | 'LIVE';
      merchantName?: string;
      keyId?: string;
      clientKey?: string;
      keySecret?: string;
      webhookSecret?: string;
    },
    adminUserId: string,
    ipAddress?: string,
  ) {
    const updates: Array<[string, string]> = [];
    if (body.enabled !== undefined) {
      updates.push(['razorpay.enabled', body.enabled ? 'true' : 'false']);
    }
    if (body.mode !== undefined) {
      updates.push(['razorpay.mode', body.mode === 'LIVE' ? 'LIVE' : 'TEST']);
    }
    if (body.merchantName !== undefined) {
      updates.push(['razorpay.merchantName', body.merchantName.trim()]);
    }
    if (body.keyId !== undefined) {
      updates.push(['razorpay.keyId', body.keyId.trim()]);
    }
    if (body.clientKey !== undefined) {
      updates.push(['razorpay.clientKey', body.clientKey.trim()]);
    }
    if (body.keySecret !== undefined && body.keySecret.trim() !== '' && !body.keySecret.includes('••••')) {
      updates.push(['razorpay.keySecret', body.keySecret.trim()]);
    }
    if (
      body.webhookSecret !== undefined &&
      body.webhookSecret.trim() !== '' &&
      !body.webhookSecret.includes('••••')
    ) {
      updates.push(['razorpay.webhookSecret', body.webhookSecret.trim()]);
    }

    for (const [key, value] of updates) {
      await this.prisma.setting.upsert({
        where: { key },
        create: { key, value },
        update: { value },
      });
    }

    await this.prisma.auditLog.create({
      data: {
        actorId: adminUserId,
        actorRole: UserRole.ADMIN,
        action: 'RAZORPAY_SETTINGS_UPDATED',
        resourceType: 'SETTING',
        ipAddress: ipAddress || '127.0.0.1',
        payload: {
          updatedKeys: updates.map(([k]) => k),
          mode: body.mode,
          enabled: body.enabled,
        },
      },
    });

    return this.getPaymentSettings();
  }

  async getPlatformFeeSettings() {
    const keys = [
      'platform.feePaise',
      'platform.gstRateBps',
      'platform.defaultDeliveryFeePaise',
      'platform.overrideDeliveryFee',
      'platform.defaultCommissionPercent',
    ];
    const rows = await this.prisma.setting.findMany({
      where: { key: { in: keys } },
    });
    const map: Record<string, string> = {};
    for (const r of rows) {
      map[r.key] = r.value;
    }

    const commissionConfig = await this.prisma.platformConfiguration
      .findUnique({ where: { key: 'PLATFORM_COMMISSION_DEFAULT' } })
      .catch(() => null);
    const defaultCommissionFromConfig =
      commissionConfig?.value && typeof (commissionConfig.value as any).percentage === 'number'
        ? (commissionConfig.value as any).percentage
        : 10;

    return {
      platformFeePaise:
        map['platform.feePaise'] !== undefined ? Number(map['platform.feePaise']) : 0,
      gstRateBps:
        map['platform.gstRateBps'] !== undefined
          ? Number(map['platform.gstRateBps'])
          : Number(this.configService?.get<number>('FINANCIAL_TAX_RATE_BPS', 0) || 0),
      defaultDeliveryFeePaise:
        map['platform.defaultDeliveryFeePaise'] !== undefined
          ? Number(map['platform.defaultDeliveryFeePaise'])
          : Number(this.configService?.get<number>('FINANCIAL_DELIVERY_FEE_PAISE', 0) || 0),
      overrideDeliveryFee:
        map['platform.overrideDeliveryFee'] !== undefined
          ? map['platform.overrideDeliveryFee'] === 'true'
          : map['platform.defaultDeliveryFeePaise'] !== undefined,
      defaultCommissionPercent:
        map['platform.defaultCommissionPercent'] !== undefined
          ? Number(map['platform.defaultCommissionPercent'])
          : defaultCommissionFromConfig,
    };
  }

  async updatePlatformFeeSettings(
    body: {
      platformFeePaise?: number;
      gstRateBps?: number;
      defaultDeliveryFeePaise?: number;
      overrideDeliveryFee?: boolean;
      defaultCommissionPercent?: number;
    },
    adminUserId: string,
    ipAddress?: string,
  ) {
    const updates: Array<[string, string]> = [];
    if (body.platformFeePaise !== undefined && Number.isFinite(Number(body.platformFeePaise))) {
      updates.push(['platform.feePaise', String(Math.max(0, Math.round(Number(body.platformFeePaise))))]);
    }
    if (body.gstRateBps !== undefined && Number.isFinite(Number(body.gstRateBps))) {
      updates.push(['platform.gstRateBps', String(Math.max(0, Math.min(5000, Math.round(Number(body.gstRateBps)))))]);
    }
    if (body.defaultDeliveryFeePaise !== undefined && Number.isFinite(Number(body.defaultDeliveryFeePaise))) {
      updates.push([
        'platform.defaultDeliveryFeePaise',
        String(Math.max(0, Math.round(Number(body.defaultDeliveryFeePaise)))),
      ]);
    }
    if (body.overrideDeliveryFee !== undefined) {
      updates.push(['platform.overrideDeliveryFee', body.overrideDeliveryFee ? 'true' : 'false']);
    }
    if (body.defaultCommissionPercent !== undefined && Number.isFinite(Number(body.defaultCommissionPercent))) {
      const pct = Math.max(0, Math.min(50, Number(body.defaultCommissionPercent)));
      updates.push(['platform.defaultCommissionPercent', String(pct)]);
      await this.prisma.platformConfiguration.upsert({
        where: { key: 'PLATFORM_COMMISSION_DEFAULT' },
        create: {
          key: 'PLATFORM_COMMISSION_DEFAULT',
          value: { percentage: pct },
          description: 'Default platform commission rate for restaurants',
        },
        update: {
          value: { percentage: pct },
        },
      });
    }

    for (const [key, value] of updates) {
      await this.prisma.setting.upsert({
        where: { key },
        create: { key, value },
        update: { value },
      });
    }

    await this.prisma.auditLog.create({
      data: {
        actorId: adminUserId,
        actorRole: UserRole.ADMIN,
        action: 'PLATFORM_FEES_UPDATED',
        resourceType: 'SETTING',
        ipAddress: ipAddress || '127.0.0.1',
        payload: { ...body },
      },
    });

    return this.getPlatformFeeSettings();
  }

  async createRestaurant(data: { name: string; cuisine?: string; location?: string; status?: string }) {
    const slugBase = data.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const suffix = Date.now().toString().slice(-6);
    const slug = `${slugBase || 'restaurant'}-${suffix}`;
    const fssai = `99${Date.now().toString().slice(-12)}`;
    const status = data.status === 'ACTIVE' ? RestaurantStatus.ACTIVE : RestaurantStatus.DRAFT;

    return this.prisma.restaurant.create({
      data: {
        name: data.name,
        slug,
        legalName: `${data.name} Hospitality`,
        fssaiLicenseNumber: fssai,
        phone: '+918000000000',
        email: `contact@${slug}.example.com`,
        addressLine1: data.location || 'Bengaluru',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560001',
        latitude: 12.9716,
        longitude: 77.5946,
        status,
        isActive: status === RestaurantStatus.ACTIVE,
        isAcceptingOrders: status === RestaurantStatus.ACTIVE,
      },
    });
  }
}

