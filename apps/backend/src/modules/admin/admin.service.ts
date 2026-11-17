import { Injectable, NotFoundException, Logger, Optional } from '@nestjs/common';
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
}

