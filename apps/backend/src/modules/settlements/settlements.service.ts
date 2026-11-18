import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Logger,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { LedgerService } from '../ledger/ledger.service';
import {
  GenerateSettlementBatchDto,
  DisburseSettlementDto,
  CancelSettlementDto,
  SettlementFilterDto,
} from './dto/settlement.dto';
import {
  SettlementStatus,
  OrderStatus,
  RefundStatus,
  EntryType,
  JournalSourceType,
  Prisma,
} from '@prisma/client';

@Injectable()
export class SettlementsService {
  private readonly logger = new Logger(SettlementsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly ledgerService: LedgerService,
    @Optional()
    private readonly configService?: ConfigService,
  ) {}

  /**
   * Generates settlement batch for a given time window.
   * Finds all fulfilled orders without settlement items and calculates
   * gross sales, cash collected, refunds, platform commission, GST, and net payout.
   */
  async generateSettlementBatch(
    dto: GenerateSettlementBatchDto,
    actorId: string,
    ipAddress?: string,
  ) {
    const periodStart = new Date(dto.periodStart);
    const periodEnd = new Date(dto.periodEnd);

    if (isNaN(periodStart.getTime()) || isNaN(periodEnd.getTime())) {
      throw new BadRequestException('Invalid periodStart or periodEnd date format');
    }

    if (periodStart >= periodEnd) {
      throw new BadRequestException('periodStart must be strictly before periodEnd');
    }

    const restaurantWhere: Prisma.RestaurantWhereInput = {};
    if (dto.restaurantId) {
      restaurantWhere.id = dto.restaurantId;
    }

    const restaurants = await this.prisma.restaurant.findMany({
      where: restaurantWhere,
      select: {
        id: true,
        name: true,
        commissionRatePercentage: true,
        isActive: true,
      },
    });

    if (restaurants.length === 0) {
      throw new NotFoundException('No matching restaurants found');
    }

    const createdSettlements: any[] = [];
    const gstRateBps = this.configService?.get<number>('finance.gstRateBps') ?? 1800; // Configurable GST on commission (default 18.00%)
    const isTaxPolicyApproved = this.configService?.get<boolean>('finance.taxPolicyApproved') ?? false;

    for (const restaurant of restaurants) {
      // Find all completed/fulfilled orders for this restaurant within the window that have not been settled
      const orders = await this.prisma.order.findMany({
        where: {
          restaurantId: restaurant.id,
          status: OrderStatus.FULFILLED,
          createdAt: { gte: periodStart, lte: periodEnd },
          settlementItem: null, // Order has not yet been attached to a settlement item
        },
        include: {
          cashCollections: true,
          refunds: {
            where: { status: RefundStatus.PROCESSED },
          },
        },
      });

      if (orders.length === 0) {
        this.logger.log(`No un-settled orders for restaurant ${restaurant.name} (${restaurant.id}) in period`);
        continue;
      }

      // Check commission rate policy
      const rawComm = restaurant.commissionRatePercentage;
      const commissionRate = rawComm !== null && rawComm !== undefined ? Number(rawComm) : null;
      const isPolicyBlocked = commissionRate === null || isNaN(commissionRate) || commissionRate < 0;

      // Aggregations
      const grossOrderValuePaise = orders.reduce((sum, o) => sum + o.totalAmountPaise, 0);
      const cashCollectedPaise = orders.reduce(
        (sum, o) =>
          sum +
          o.cashCollections.reduce((cSum, c) => cSum + c.amountCollectedPaise, 0),
        0,
      );
      const totalRefundsPaise = orders.reduce(
        (sum, o) =>
          sum +
          o.refunds.reduce((rSum, r) => rSum + r.amountPaise, 0),
        0,
      );

      let platformCommissionPaise = 0;
      let taxOnCommissionPaise = 0;
      let netPayoutPaise = 0;
      let status: SettlementStatus = SettlementStatus.DRAFT;
      let policyBlockedReason: string | null = null;
      let commissionBps = 0;
      let settlementNotes = 'Generated via batch job';

      if (isPolicyBlocked) {
        status = SettlementStatus.BLOCKED_PENDING_POLICY;
        policyBlockedReason = !isTaxPolicyApproved
          ? 'Commission rate policy unconfigured; Tax policy is unapproved/undecided'
          : 'Commission rate policy unconfigured or invalid for restaurant';
        settlementNotes = !isTaxPolicyApproved
          ? '[PROVISIONAL TAX] Settlement generated with policy block: Commission unconfigured and tax policy unapproved'
          : 'Settlement generated with policy block: Commission rate unconfigured';
        netPayoutPaise = 0;
      } else {
        commissionBps = Math.round(commissionRate * 100); // 10.00% -> 1000 bps
        platformCommissionPaise = Math.round((grossOrderValuePaise * commissionBps) / 10000);
        taxOnCommissionPaise = Math.round((platformCommissionPaise * gstRateBps) / 10000);

        // Net payout invariant: Gross - CashCollected - Refunds - Commission - GST
        const calculatedNet =
          grossOrderValuePaise -
          cashCollectedPaise -
          totalRefundsPaise -
          platformCommissionPaise -
          taxOnCommissionPaise;

        // If restaurant collected more cash than net earnings, net payout is 0 (positive invariant)
        netPayoutPaise = Math.max(0, calculatedNet);

        // If tax policy is undecided / unapproved, clearly flag as provisional and block disbursement
        if (!isTaxPolicyApproved) {
          status = SettlementStatus.BLOCKED_PENDING_POLICY;
          policyBlockedReason = 'Tax policy is unapproved/undecided (FINANCE_TAX_POLICY_APPROVED is not true). Settlement disbursement is blocked pending approved tax policy';
          settlementNotes = `[PROVISIONAL TAX] Tax on commission calculated at provisional ${gstRateBps} bps pending approved corporate tax policy. Settlement disbursement is blocked until tax treatment is approved.`;
        }
      }

      const settlementRef = `SETTLE-${restaurant.id.substring(0, 8).toUpperCase()}-${Date.now()}`;

      const settlement = await this.prisma.$transaction(async (tx) => {
        const created = await tx.restaurantSettlement.create({
          data: {
            settlementReference: settlementRef,
            restaurantId: restaurant.id,
            periodStart,
            periodEnd,
            grossOrderValuePaise,
            platformCommissionPaise,
            taxOnCommissionPaise,
            cashCollectedPaise,
            totalRefundsPaise,
            adjustmentPaise: 0,
            netPayoutPaise,
            status,
            policyBlockedReason,
            notes: settlementNotes,
          },
        });

        // Create settlement items linking each child order
        await tx.settlementItem.createMany({
          data: orders.map((o) => {
            const orderComm = isPolicyBlocked ? 0 : Math.round((o.totalAmountPaise * commissionBps) / 10000);
            return {
              settlementId: created.id,
              orderId: o.id,
              orderAmountPaise: o.totalAmountPaise,
              commissionPaise: orderComm,
              netOrderPayoutPaise: o.totalAmountPaise - orderComm,
            };
          }),
        });

        return created;
      });

      await this.auditService.logAction({
        actorId,
        action: 'SETTLEMENT_BATCH_GENERATED',
        resourceType: 'settlement',
        resourceId: settlement.id,
        payload: {
          restaurantId: restaurant.id,
          settlementReference: settlementRef,
          orderCount: orders.length,
          grossOrderValuePaise,
          cashCollectedPaise,
          totalRefundsPaise,
          netPayoutPaise,
          status,
        },
        ipAddress,
      });

      createdSettlements.push({
        ...settlement,
        orderCount: orders.length,
        restaurantName: restaurant.name,
      });
    }

    return {
      message: `Settlement batch generation completed. Created ${createdSettlements.length} settlement records.`,
      settlements: createdSettlements,
    };
  }

  async getSettlements(dto: SettlementFilterDto) {
    const page = Math.max(1, dto.page || 1);
    const limit = Math.min(100, Math.max(1, dto.limit || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.RestaurantSettlementWhereInput = {};
    if (dto.restaurantId) where.restaurantId = dto.restaurantId;
    if (dto.status) where.status = dto.status;

    const [items, total] = await Promise.all([
      this.prisma.restaurantSettlement.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          restaurant: { select: { id: true, name: true } },
          approver: {
            select: {
              id: true,
              phone: true,
              profile: { select: { firstName: true, lastName: true } },
            },
          },
          _count: { select: { items: true } },
        },
      }),
      this.prisma.restaurantSettlement.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async getSettlementById(settlementId: string) {
    const settlement = await this.prisma.restaurantSettlement.findUnique({
      where: { id: settlementId },
      include: {
        restaurant: true,
        approver: {
          select: {
            id: true,
            phone: true,
            profile: { select: { firstName: true, lastName: true } },
          },
        },
        items: {
          include: {
            order: {
              select: {
                id: true,
                orderNumber: true,
                totalAmountPaise: true,
                status: true,
                createdAt: true,
              },
            },
          },
        },
      },
    });

    if (!settlement) {
      throw new NotFoundException('Settlement not found');
    }

    return settlement;
  }

  async getRestaurantSettlements(restaurantId: string, dto: SettlementFilterDto) {
    return this.getSettlements({ ...dto, restaurantId });
  }

  async approveSettlement(settlementId: string, adminUserId: string, ipAddress?: string) {
    const isTaxPolicyApproved = this.configService?.get<boolean>('finance.taxPolicyApproved') ?? false;
    if (!isTaxPolicyApproved) {
      throw new BadRequestException(
        'Cannot approve settlement: Platform tax policy is unapproved/undecided. Settlement approval based on unapproved tax assumptions is prohibited.',
      );
    }

    const settlement = await this.prisma.restaurantSettlement.findUnique({
      where: { id: settlementId },
    });

    if (!settlement) {
      throw new NotFoundException('Settlement not found');
    }

    if (settlement.status === SettlementStatus.BLOCKED_PENDING_POLICY) {
      throw new BadRequestException(
        `Cannot approve settlement in ${settlement.status} status. Reason: ${settlement.policyBlockedReason}`,
      );
    }

    if (settlement.status !== SettlementStatus.DRAFT) {
      throw new BadRequestException(
        `Cannot approve settlement in status ${settlement.status}. Only DRAFT settlements can be approved.`,
      );
    }

    const updated = await this.prisma.restaurantSettlement.update({
      where: { id: settlementId },
      data: {
        status: SettlementStatus.APPROVED,
        approvedBy: adminUserId,
      },
      include: {
        restaurant: { select: { id: true, name: true } },
      },
    });

    await this.auditService.logAction({
      actorId: adminUserId,
      action: 'SETTLEMENT_APPROVED',
      resourceType: 'settlement',
      resourceId: settlementId,
      payload: {
        settlementReference: settlement.settlementReference,
        netPayoutPaise: settlement.netPayoutPaise,
      },
      ipAddress,
    });

    return updated;
  }

  async recordManualDisbursement(
    settlementId: string,
    dto: DisburseSettlementDto,
    adminUserId: string,
    ipAddress?: string,
  ) {
    const isTaxPolicyApproved = this.configService?.get<boolean>('finance.taxPolicyApproved') ?? false;
    if (!isTaxPolicyApproved) {
      throw new BadRequestException(
        'Cannot disburse settlement: Platform tax policy is unapproved/undecided. Settlement disbursement based on unapproved tax assumptions is prohibited.',
      );
    }

    const settlement = await this.prisma.restaurantSettlement.findUnique({
      where: { id: settlementId },
      include: { restaurant: true },
    });

    if (!settlement) {
      throw new NotFoundException('Settlement not found');
    }

    if (settlement.status !== SettlementStatus.APPROVED) {
      throw new BadRequestException(
        `Cannot disburse settlement in status ${settlement.status}. Only APPROVED settlements can be disbursed.`,
      );
    }

    const disbursedAt = dto.disbursedAt ? new Date(dto.disbursedAt) : new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.restaurantSettlement.update({
        where: { id: settlementId },
        data: {
          status: SettlementStatus.DISBURSED,
          payoutTransactionRef: dto.payoutTransactionRef,
          disbursedAt,
          notes: dto.notes ? `${settlement.notes || ''} | ${dto.notes}`.trim() : settlement.notes,
        },
      });

      // Post Balanced Double-Entry Financial Ledger Entry
      // Debits:
      //  2010_MERCHANT_PAYABLE (Clears net payout liability + commission + tax deduction)
      // Credits:
      //  1030_BANK_CLEARING (Funds transferred via bank)
      //  4010_PLATFORM_COMMISSION_REVENUE (Commission recognized)
      //  2030_TAX_ON_COMMISSION_PAYABLE (GST on commission recognized)
      const totalLiabilityCleared =
        settlement.netPayoutPaise +
        settlement.platformCommissionPaise +
        settlement.taxOnCommissionPaise;

      if (totalLiabilityCleared > 0) {
        const lines: any[] = [
          {
            accountCode: '2010_MERCHANT_PAYABLE',
            entryType: EntryType.DEBIT,
            amountPaise: totalLiabilityCleared,
            restaurantId: settlement.restaurantId,
            description: `Settlement payout & fee deduction for ${settlement.settlementReference}`,
          },
        ];

        if (settlement.netPayoutPaise > 0) {
          lines.push({
            accountCode: '1030_BANK_CLEARING',
            entryType: EntryType.CREDIT,
            amountPaise: settlement.netPayoutPaise,
            description: `Bank disbursement: Ref ${dto.payoutTransactionRef}`,
          });
        }

        if (settlement.platformCommissionPaise > 0) {
          lines.push({
            accountCode: '4010_PLATFORM_COMMISSION_REVENUE',
            entryType: EntryType.CREDIT,
            amountPaise: settlement.platformCommissionPaise,
            description: `Commission revenue for ${settlement.settlementReference}`,
          });
        }

        if (settlement.taxOnCommissionPaise > 0) {
          lines.push({
            accountCode: '2030_TAX_ON_COMMISSION_PAYABLE',
            entryType: EntryType.CREDIT,
            amountPaise: settlement.taxOnCommissionPaise,
            description: `GST on commission for ${settlement.settlementReference}`,
          });
        }

        await this.ledgerService.postJournalEntry(
          {
            description: `Settlement Disbursement #${settlement.settlementReference}`,
            sourceType: JournalSourceType.SETTLEMENT_DISBURSEMENT,
            sourceId: settlement.id,
            postedBy: adminUserId,
            lines,
          },
          tx,
        );
      }

      return result;
    });

    await this.auditService.logAction({
      actorId: adminUserId,
      action: 'SETTLEMENT_DISBURSED',
      resourceType: 'settlement',
      resourceId: settlementId,
      payload: {
        settlementReference: settlement.settlementReference,
        payoutTransactionRef: dto.payoutTransactionRef,
        netPayoutPaise: settlement.netPayoutPaise,
      },
      ipAddress,
    });

    return updated;
  }

  async cancelSettlement(
    settlementId: string,
    dto: CancelSettlementDto,
    adminUserId: string,
    ipAddress?: string,
  ) {
    const settlement = await this.prisma.restaurantSettlement.findUnique({
      where: { id: settlementId },
    });

    if (!settlement) {
      throw new NotFoundException('Settlement not found');
    }

    if (settlement.status === SettlementStatus.DISBURSED) {
      throw new BadRequestException('Cannot cancel a DISBURSED settlement');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      // Remove child order links so the orders become eligible for future batch generation
      await tx.settlementItem.deleteMany({
        where: { settlementId },
      });

      return tx.restaurantSettlement.update({
        where: { id: settlementId },
        data: {
          status: SettlementStatus.CANCELLED,
          notes: `${settlement.notes || ''} | Cancelled: ${dto.reason}`.trim(),
        },
      });
    });

    await this.auditService.logAction({
      actorId: adminUserId,
      action: 'SETTLEMENT_CANCELLED',
      resourceType: 'settlement',
      resourceId: settlementId,
      payload: {
        settlementReference: settlement.settlementReference,
        reason: dto.reason,
      },
      ipAddress,
    });

    return updated;
  }
}
