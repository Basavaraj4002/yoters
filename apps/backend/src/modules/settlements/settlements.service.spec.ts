import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SettlementsService } from './settlements.service';
import { PrismaService } from '../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { LedgerService } from '../ledger/ledger.service';
import { SettlementStatus, OrderStatus, RefundStatus } from '@prisma/client';

describe('SettlementsService (Unit Tests)', () => {
  let service: SettlementsService;
  let prisma: any;
  let auditService: any;
  let ledgerService: any;
  let configService: any;

  const mockRestaurant = {
    id: 'rest-1',
    name: 'Tandoor Grill Indiranagar',
    commissionRatePercentage: 10.0,
    isActive: true,
  };

  beforeEach(async () => {
    prisma = {
      restaurant: {
        findMany: jest.fn().mockResolvedValue([mockRestaurant]),
      },
      order: {
        findMany: jest.fn(),
      },
      restaurantSettlement: {
        create: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      settlementItem: {
        createMany: jest.fn().mockResolvedValue({ count: 2 }),
        deleteMany: jest.fn().mockResolvedValue({ count: 2 }),
      },
      $transaction: jest.fn().mockImplementation(async (callback) => {
        return callback(prisma);
      }),
    };

    auditService = {
      logAction: jest.fn().mockResolvedValue(true),
    };

    ledgerService = {
      postJournalEntry: jest.fn().mockResolvedValue({ id: 'je-settle' }),
    };

    configService = {
      get: jest.fn().mockImplementation((key: string, defaultVal?: any) => {
        if (key === 'finance.gstRateBps') return 1800; // 18% GST
        if (key === 'finance.taxPolicyApproved') return true;
        return defaultVal;
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SettlementsService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: auditService },
        { provide: LedgerService, useValue: ledgerService },
        { provide: ConfigService, useValue: configService },
      ],
    }).compile();

    service = module.get<SettlementsService>(SettlementsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('generateSettlementBatch', () => {
    it('should accurately calculate gross, cash collected, refunds, commission, GST and net payout', async () => {
      const mockOrders = [
        {
          id: 'ord-1',
          totalAmountPaise: 100000, // ₹1000
          cashCollections: [{ amountCollectedPaise: 20000 }], // ₹200 cash collected
          refunds: [],
        },
        {
          id: 'ord-2',
          totalAmountPaise: 50000, // ₹500
          cashCollections: [],
          refunds: [{ amountPaise: 10000, status: RefundStatus.PROCESSED }], // ₹100 refund
        },
      ];

      prisma.order.findMany.mockResolvedValueOnce(mockOrders);
      prisma.restaurantSettlement.create.mockImplementation(({ data }) => Promise.resolve({ id: 'settle-1', ...data }));

      const result = await service.generateSettlementBatch(
        {
          periodStart: '2026-11-01T00:00:00.000Z',
          periodEnd: '2026-11-07T23:59:59.999Z',
          restaurantId: 'rest-1',
        },
        'admin-user-1',
      );

      expect(result.settlements).toHaveLength(1);
      const s = result.settlements[0];

      // Calculations:
      // Gross: 100000 + 50000 = 150000 paise (₹1500)
      // Cash Collected: 20000 paise (₹200)
      // Refunds: 10000 paise (₹100)
      // Commission: 10% of 150000 = 15000 paise (₹150)
      // GST: 18% of 15000 = 2700 paise (₹27)
      // Net Payout: 150000 - 20000 - 10000 - 15000 - 2700 = 102300 paise (₹1023)
      expect(s.grossOrderValuePaise).toBe(150000);
      expect(s.cashCollectedPaise).toBe(20000);
      expect(s.totalRefundsPaise).toBe(10000);
      expect(s.platformCommissionPaise).toBe(15000);
      expect(s.taxOnCommissionPaise).toBe(2700);
      expect(s.netPayoutPaise).toBe(102300);
      expect(s.status).toBe(SettlementStatus.DRAFT);
      expect(prisma.settlementItem.createMany).toHaveBeenCalled();
      expect(auditService.logAction).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'SETTLEMENT_BATCH_GENERATED' }),
      );
    });

    it('should set status to BLOCKED_PENDING_POLICY when commission policy is unconfigured', async () => {
      prisma.restaurant.findMany.mockResolvedValueOnce([
        {
          id: 'rest-unconfigured',
          name: 'Restaurant Missing Policy',
          commissionRatePercentage: null, // Policy missing!
          isActive: true,
        },
      ]);

      prisma.order.findMany.mockResolvedValueOnce([
        {
          id: 'ord-3',
          totalAmountPaise: 50000,
          cashCollections: [],
          refunds: [],
        },
      ]);

      prisma.restaurantSettlement.create.mockImplementation(({ data }) => Promise.resolve({ id: 'settle-blocked', ...data }));

      const result = await service.generateSettlementBatch(
        {
          periodStart: '2026-11-01T00:00:00.000Z',
          periodEnd: '2026-11-07T23:59:59.999Z',
        },
        'admin-user-1',
      );

      expect(result.settlements).toHaveLength(1);
      const s = result.settlements[0];
      expect(s.status).toBe(SettlementStatus.BLOCKED_PENDING_POLICY);
      expect(s.policyBlockedReason).toContain('Commission rate policy unconfigured');
      expect(s.netPayoutPaise).toBe(0);
    });
  });

  describe('approveSettlement', () => {
    it('should successfully approve a DRAFT settlement', async () => {
      prisma.restaurantSettlement.findUnique.mockResolvedValueOnce({
        id: 'settle-draft',
        status: SettlementStatus.DRAFT,
        settlementReference: 'SETTLE-001',
        netPayoutPaise: 80000,
      });

      prisma.restaurantSettlement.update.mockResolvedValueOnce({
        id: 'settle-draft',
        status: SettlementStatus.APPROVED,
        approvedBy: 'admin-finance-1',
      });

      const approved = await service.approveSettlement('settle-draft', 'admin-finance-1');
      expect(approved.status).toBe(SettlementStatus.APPROVED);
      expect(auditService.logAction).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'SETTLEMENT_APPROVED' }),
      );
    });

    it('should REJECT approving a BLOCKED_PENDING_POLICY settlement', async () => {
      prisma.restaurantSettlement.findUnique.mockResolvedValueOnce({
        id: 'settle-blocked',
        status: SettlementStatus.BLOCKED_PENDING_POLICY,
        policyBlockedReason: 'Commission policy unconfigured',
      });

      await expect(
        service.approveSettlement('settle-blocked', 'admin-finance-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should REJECT approving settlement when tax policy is unapproved/undecided', async () => {
      configService.get.mockImplementationOnce((key: string) => {
        if (key === 'finance.taxPolicyApproved') return false;
        return null;
      });

      await expect(
        service.approveSettlement('settle-any', 'admin-finance-1'),
      ).rejects.toThrow(/tax policy is unapproved\/undecided/i);
    });
  });

  describe('recordManualDisbursement', () => {
    it('should disburse an APPROVED settlement and post balanced double-entry ledger entry', async () => {
      prisma.restaurantSettlement.findUnique.mockResolvedValueOnce({
        id: 'settle-appr',
        settlementReference: 'SETTLE-REST1-001',
        restaurantId: 'rest-1',
        status: SettlementStatus.APPROVED,
        netPayoutPaise: 102300,
        platformCommissionPaise: 15000,
        taxOnCommissionPaise: 2700,
        notes: 'Pre-existing notes',
      });

      prisma.restaurantSettlement.update.mockResolvedValueOnce({
        id: 'settle-appr',
        status: SettlementStatus.DISBURSED,
        payoutTransactionRef: 'UTR-HDFC-99887766',
      });

      const disbursed = await service.recordManualDisbursement(
        'settle-appr',
        {
          payoutTransactionRef: 'UTR-HDFC-99887766',
          notes: 'Disbursed via HDFC Corporate NetBanking',
        },
        'admin-finance-1',
      );

      expect(disbursed.status).toBe(SettlementStatus.DISBURSED);
      expect(ledgerService.postJournalEntry).toHaveBeenCalledWith(
        expect.objectContaining({
          description: expect.stringContaining('Settlement Disbursement #SETTLE-REST1-001'),
          sourceType: 'SETTLEMENT_DISBURSEMENT',
          lines: expect.arrayContaining([
            expect.objectContaining({
              accountCode: '2010_MERCHANT_PAYABLE',
              entryType: 'DEBIT',
              amountPaise: 102300 + 15000 + 2700, // Total liability cleared
            }),
            expect.objectContaining({
              accountCode: '1030_BANK_CLEARING',
              entryType: 'CREDIT',
              amountPaise: 102300,
            }),
            expect.objectContaining({
              accountCode: '4010_PLATFORM_COMMISSION_REVENUE',
              entryType: 'CREDIT',
              amountPaise: 15000,
            }),
            expect.objectContaining({
              accountCode: '2030_TAX_ON_COMMISSION_PAYABLE',
              entryType: 'CREDIT',
              amountPaise: 2700,
            }),
          ]),
        }),
        expect.anything(),
      );
    });

    it('should REJECT disbursement of a DRAFT or non-APPROVED settlement', async () => {
      prisma.restaurantSettlement.findUnique.mockResolvedValueOnce({
        id: 'settle-draft',
        status: SettlementStatus.DRAFT,
      });

      await expect(
        service.recordManualDisbursement(
          'settle-draft',
          { payoutTransactionRef: 'UTR-1234' },
          'admin-1',
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should REJECT disbursement when tax policy is unapproved/undecided', async () => {
      configService.get.mockImplementationOnce((key: string) => {
        if (key === 'finance.taxPolicyApproved') return false;
        return null;
      });

      await expect(
        service.recordManualDisbursement(
          'settle-any',
          { payoutTransactionRef: 'UTR-1234' },
          'admin-1',
        ),
      ).rejects.toThrow(/tax policy is unapproved\/undecided/i);
    });
  });

  describe('cancelSettlement', () => {
    it('should cancel settlement and delete items to release orders for next batch', async () => {
      prisma.restaurantSettlement.findUnique.mockResolvedValueOnce({
        id: 'settle-draft-2',
        status: SettlementStatus.DRAFT,
        settlementReference: 'SETTLE-002',
      });

      prisma.restaurantSettlement.update.mockResolvedValueOnce({
        id: 'settle-draft-2',
        status: SettlementStatus.CANCELLED,
      });

      const cancelled = await service.cancelSettlement(
        'settle-draft-2',
        { reason: 'Incorrect settlement date range specified' },
        'admin-1',
      );

      expect(cancelled.status).toBe(SettlementStatus.CANCELLED);
      expect(prisma.settlementItem.deleteMany).toHaveBeenCalledWith({ where: { settlementId: 'settle-draft-2' } });
      expect(auditService.logAction).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'SETTLEMENT_CANCELLED' }),
      );
    });

    it('should REJECT cancellation of a DISBURSED settlement', async () => {
      prisma.restaurantSettlement.findUnique.mockResolvedValueOnce({
        id: 'settle-disbursed',
        status: SettlementStatus.DISBURSED,
      });

      await expect(
        service.cancelSettlement('settle-disbursed', { reason: 'Try cancel' }, 'admin-1'),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
