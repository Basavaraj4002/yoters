import {
  Injectable,
  BadRequestException,
  ConflictException,
  NotFoundException,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import {
  LedgerAccountType,
  EntryType,
  JournalSourceType,
  Prisma,
} from '@prisma/client';
import * as crypto from 'crypto';

export interface PostJournalLine {
  accountCode: string;
  entryType: EntryType;
  amountPaise: number;
  description?: string;
  restaurantId?: string;
}

export interface PostJournalParams {
  description: string;
  sourceType: JournalSourceType;
  sourceId?: string;
  postedBy?: string;
  lines: PostJournalLine[];
}

export const STANDARD_ACCOUNTS = [
  {
    code: '1010_CASH_ON_HAND',
    name: 'Cash on Hand (Restaurant / Rider Collections)',
    type: LedgerAccountType.ASSET,
  },
  {
    code: '1020_GATEWAY_RECEIVABLE',
    name: 'Payment Gateway Receivable (Razorpay Escrow/Nodal)',
    type: LedgerAccountType.ASSET,
  },
  {
    code: '1030_BANK_CLEARING',
    name: 'Bank Payout Clearing Account',
    type: LedgerAccountType.ASSET,
  },
  {
    code: '2010_MERCHANT_PAYABLE',
    name: 'Restaurant Merchant Payable',
    type: LedgerAccountType.LIABILITY,
  },
  {
    code: '2020_REFUND_PAYABLE',
    name: 'Customer Refund Payable',
    type: LedgerAccountType.LIABILITY,
  },
  {
    code: '2030_TAX_ON_COMMISSION_PAYABLE',
    name: 'GST on Platform Commission Payable',
    type: LedgerAccountType.LIABILITY,
  },
  {
    code: '4010_PLATFORM_COMMISSION_REVENUE',
    name: 'Platform Commission Revenue',
    type: LedgerAccountType.REVENUE,
  },
  {
    code: '5010_PAYMENT_GATEWAY_FEES',
    name: 'Payment Gateway Processing Expense',
    type: LedgerAccountType.EXPENSE,
  },
];

@Injectable()
export class LedgerService implements OnModuleInit {
  private readonly logger = new Logger(LedgerService.name);

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    await this.ensureStandardAccounts().catch((err) => {
      this.logger.warn(`Standard accounts check/init deferred: ${err.message}`);
    });
  }

  /**
   * Initializes the standard system chart of accounts if missing.
   */
  async ensureStandardAccounts() {
    for (const acc of STANDARD_ACCOUNTS) {
      await this.prisma.ledgerAccount.upsert({
        where: { code: acc.code },
        update: {},
        create: {
          code: acc.code,
          name: acc.name,
          type: acc.type,
          isActive: true,
        },
      });
    }
  }

  /**
   * Generates a collision-resistant unique entry number.
   */
  private generateEntryNumber(sourceType: JournalSourceType): string {
    const prefix = sourceType.slice(0, 4).toUpperCase();
    const timestamp = Date.now().toString().slice(-6);
    const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
    return `JRN-${prefix}-${timestamp}-${rand}`;
  }

  /**
   * Posts an atomic, balanced, append-only journal entry.
   * Enforces: Total Debits === Total Credits.
   */
  async postJournalEntry(
    params: PostJournalParams,
    txClient?: Prisma.TransactionClient,
  ) {
    const { description, sourceType, sourceId, postedBy, lines } = params;

    if (!lines || lines.length < 2) {
      throw new BadRequestException(
        'A journal entry must contain at least two ledger lines to satisfy double-entry accounting',
      );
    }

    // 1. Validate line amounts and balance
    let totalDebits = 0;
    let totalCredits = 0;

    for (const line of lines) {
      if (!Number.isInteger(line.amountPaise) || line.amountPaise <= 0) {
        throw new BadRequestException(
          `Invalid entry amount ${line.amountPaise} paise. All ledger amounts must be positive integers.`,
        );
      }

      if (line.entryType === EntryType.DEBIT) {
        totalDebits += line.amountPaise;
      } else if (line.entryType === EntryType.CREDIT) {
        totalCredits += line.amountPaise;
      } else {
        throw new BadRequestException(`Invalid entry type: ${line.entryType}`);
      }
    }

    if (totalDebits !== totalCredits) {
      throw new BadRequestException(
        `Unbalanced journal entry: Total Debits (₹${(totalDebits / 100).toFixed(2)}) must equal Total Credits (₹${(totalCredits / 100).toFixed(2)})`,
      );
    }

    const runner = async (tx: Prisma.TransactionClient) => {
      // 2. Idempotency Check: Prevent duplicate postings for the same financial source
      if (sourceId) {
        const existing = await tx.journalEntry.findFirst({
          where: {
            sourceType,
            sourceId,
          },
          include: { lines: { include: { account: true } } },
        });

        if (existing) {
          this.logger.log(
            `[IDEMPOTENT HIT] Journal entry already posted for ${sourceType}:${sourceId} (Entry: ${existing.entryNumber}). Skipping duplicate.`,
          );
          return existing;
        }
      }

      // 3. Resolve accounts
      const entryLinesData = [];
      for (const line of lines) {
        let account = await tx.ledgerAccount.findUnique({
          where: { code: line.accountCode },
        });

        if (!account) {
          // If merchant sub-account, auto-create
          if (line.restaurantId) {
            account = await tx.ledgerAccount.create({
              data: {
                code: line.accountCode,
                name: `Merchant Account (${line.restaurantId})`,
                type: LedgerAccountType.LIABILITY,
                restaurantId: line.restaurantId,
              },
            });
          } else {
            throw new NotFoundException(
              `Ledger account with code ${line.accountCode} not found in chart of accounts`,
            );
          }
        }

        entryLinesData.push({
          accountId: account.id,
          entryType: line.entryType,
          amountPaise: line.amountPaise,
          description: line.description || description,
        });
      }

      // 4. Create Immutable Journal Entry
      const entryNumber = this.generateEntryNumber(sourceType);
      const journal = await tx.journalEntry.create({
        data: {
          entryNumber,
          description,
          sourceType,
          sourceId,
          postedBy,
          lines: {
            create: entryLinesData,
          },
        },
        include: {
          lines: {
            include: { account: true },
          },
        },
      });

      this.logger.log(
        `[LEDGER POSTED] Entry ${journal.entryNumber} (${sourceType}) posted successfully for ₹${(totalDebits / 100).toFixed(2)}`,
      );

      return journal;
    };

    if (txClient) {
      return runner(txClient);
    }

    return this.prisma.$transaction(runner);
  }

  // =========================================================================
  // HIGH-LEVEL CONVENIENCE RECORDERS (All Balanced Double-Entry)
  // =========================================================================

  /**
   * Posts balanced entry for online payment capture:
   * DEBIT:  1020_GATEWAY_RECEIVABLE (Full payment collected by Razorpay)
   * CREDIT: 2010_MERCHANT_PAYABLE (Funds payable to participating restaurants)
   */
  async recordOnlinePaymentCaptured(params: {
    paymentId: string;
    checkoutId: string;
    amountPaise: number;
    checkoutCode: string;
    childOrders: Array<{ restaurantId: string; amountPaise: number }>;
  }, txClient?: Prisma.TransactionClient) {
    const { paymentId, checkoutId, amountPaise, checkoutCode, childOrders } = params;

    const lines: PostJournalLine[] = [
      {
        accountCode: '1020_GATEWAY_RECEIVABLE',
        entryType: EntryType.DEBIT,
        amountPaise,
        description: `Gateway capture for Checkout #${checkoutCode}`,
      },
    ];

    // If multiple child orders, credit merchant payable per child order
    if (childOrders && childOrders.length > 0) {
      for (const child of childOrders) {
        lines.push({
          accountCode: '2010_MERCHANT_PAYABLE',
          entryType: EntryType.CREDIT,
          amountPaise: child.amountPaise,
          restaurantId: child.restaurantId,
          description: `Merchant credit for Restaurant ${child.restaurantId} on Checkout #${checkoutCode}`,
        });
      }
    } else {
      lines.push({
        accountCode: '2010_MERCHANT_PAYABLE',
        entryType: EntryType.CREDIT,
        amountPaise,
        description: `Merchant credit on Checkout #${checkoutCode}`,
      });
    }

    return this.postJournalEntry(
      {
        description: `Online Payment Captured for Checkout #${checkoutCode}`,
        sourceType: JournalSourceType.CHECKOUT_ONLINE_PAYMENT,
        sourceId: paymentId,
        lines,
      },
      txClient,
    );
  }

  /**
   * Posts balanced entry for cash collection:
   * DEBIT:  1010_CASH_ON_HAND (Collected by restaurant staff / delivery rider)
   * CREDIT: 2010_MERCHANT_PAYABLE (Settles merchant order obligation directly)
   */
  async recordCashCollectionEntry(params: {
    collectionId: string;
    orderId: string;
    restaurantId: string;
    amountPaise: number;
    collectedBy: string;
  }, txClient?: Prisma.TransactionClient) {
    const { collectionId, orderId, restaurantId, amountPaise, collectedBy } = params;

    const lines: PostJournalLine[] = [
      {
        accountCode: '1010_CASH_ON_HAND',
        entryType: EntryType.DEBIT,
        amountPaise,
        restaurantId,
        description: `Cash collected for Order ${orderId}`,
      },
      {
        accountCode: '2010_MERCHANT_PAYABLE',
        entryType: EntryType.CREDIT,
        amountPaise,
        restaurantId,
        description: `Cash settlement credit for Order ${orderId}`,
      },
    ];

    return this.postJournalEntry(
      {
        description: `Cash Collection for Order ${orderId}`,
        sourceType: JournalSourceType.CASH_COLLECTION,
        sourceId: collectionId,
        postedBy: collectedBy,
        lines,
      },
      txClient,
    );
  }

  /**
   * Posts balanced entry for processed refund:
   * DEBIT:  2010_MERCHANT_PAYABLE (Reduces merchant payable)
   * CREDIT: 1020_GATEWAY_RECEIVABLE (Gateway returns funds to customer)
   */
  async recordRefundProcessedEntry(params: {
    refundId: string;
    orderId?: string;
    paymentId: string;
    amountPaise: number;
    reason: string;
  }, txClient?: Prisma.TransactionClient) {
    const { refundId, orderId, amountPaise, reason } = params;

    const lines: PostJournalLine[] = [
      {
        accountCode: '2010_MERCHANT_PAYABLE',
        entryType: EntryType.DEBIT,
        amountPaise,
        description: `Refund debit: ${reason}`,
      },
      {
        accountCode: '1020_GATEWAY_RECEIVABLE',
        entryType: EntryType.CREDIT,
        amountPaise,
        description: `Gateway refund credit: ${reason}`,
      },
    ];

    return this.postJournalEntry(
      {
        description: `Refund Processed: ${reason} (Order: ${orderId || 'N/A'})`,
        sourceType: JournalSourceType.REFUND_COMPLETION,
        sourceId: refundId,
        lines,
      },
      txClient,
    );
  }

  /**
   * Posts balanced entry for restaurant settlement disbursement:
   * DEBIT:  2010_MERCHANT_PAYABLE (Clears merchant liability)
   * CREDIT: 1030_BANK_CLEARING (Funds transferred via bank)
   */
  async recordSettlementDisbursedEntry(params: {
    settlementId: string;
    restaurantId: string;
    netPayoutPaise: number;
    settlementReference: string;
    payoutTransactionRef: string;
    approvedBy?: string;
  }, txClient?: Prisma.TransactionClient) {
    const {
      settlementId,
      restaurantId,
      netPayoutPaise,
      settlementReference,
      payoutTransactionRef,
      approvedBy,
    } = params;

    const lines: PostJournalLine[] = [
      {
        accountCode: '2010_MERCHANT_PAYABLE',
        entryType: EntryType.DEBIT,
        amountPaise: netPayoutPaise,
        restaurantId,
        description: `Settlement payout for ${settlementReference}`,
      },
      {
        accountCode: '1030_BANK_CLEARING',
        entryType: EntryType.CREDIT,
        amountPaise: netPayoutPaise,
        description: `Bank disbursement: Ref ${payoutTransactionRef}`,
      },
    ];

    return this.postJournalEntry(
      {
        description: `Disbursement for Settlement #${settlementReference}`,
        sourceType: JournalSourceType.SETTLEMENT_DISBURSEMENT,
        sourceId: settlementId,
        postedBy: approvedBy,
        lines,
      },
      txClient,
    );
  }

  // =========================================================================
  // QUERY & REPORTING API
  // =========================================================================

  async getAccountBalances(restaurantId?: string) {
    const accounts = await this.prisma.ledgerAccount.findMany({
      where: restaurantId ? { restaurantId } : { isActive: true },
      include: {
        lines: {
          select: {
            entryType: true,
            amountPaise: true,
          },
        },
      },
    });

    return accounts.map((acc) => {
      let debitTotal = 0;
      let creditTotal = 0;
      for (const line of acc.lines) {
        if (line.entryType === EntryType.DEBIT) {
          debitTotal += line.amountPaise;
        } else {
          creditTotal += line.amountPaise;
        }
      }

      // Normal balance computation
      let netBalancePaise = 0;
      if (
        acc.type === LedgerAccountType.ASSET ||
        acc.type === LedgerAccountType.EXPENSE
      ) {
        netBalancePaise = debitTotal - creditTotal;
      } else {
        netBalancePaise = creditTotal - debitTotal;
      }

      return {
        id: acc.id,
        code: acc.code,
        name: acc.name,
        type: acc.type,
        restaurantId: acc.restaurantId,
        debitTotalPaise: debitTotal,
        creditTotalPaise: creditTotal,
        netBalancePaise,
        formattedNetBalance: `₹${(netBalancePaise / 100).toFixed(2)}`,
      };
    });
  }

  async getJournalEntries(options: {
    page?: number;
    limit?: number;
    sourceType?: JournalSourceType;
  }) {
    const page = options.page || 1;
    const limit = options.limit || 20;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (options.sourceType) {
      where.sourceType = options.sourceType;
    }

    const [total, entries] = await Promise.all([
      this.prisma.journalEntry.count({ where }),
      this.prisma.journalEntry.findMany({
        where,
        include: {
          lines: {
            include: { account: { select: { id: true, code: true, name: true, type: true } } },
          },
        },
        orderBy: { postedAt: 'desc' },
        skip,
        take: limit,
      }),
    ]);

    return {
      entries,
      total,
      page,
      totalPages: Math.ceil(total / limit),
    };
  }
}
