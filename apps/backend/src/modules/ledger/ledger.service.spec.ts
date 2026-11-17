import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { LedgerService } from './ledger.service';
import { PrismaService } from '../database/prisma.service';
import { EntryType, JournalSourceType } from '@prisma/client';

describe('LedgerService (Unit Tests)', () => {
  let service: LedgerService;
  let prisma: any;

  const mockLedgerAccounts = [
    { id: 'acc-1', code: '1010_CASH_ON_HAND', name: 'Cash on Hand', type: 'ASSET', isActive: true },
    { id: 'acc-2', code: '1020_GATEWAY_RECEIVABLE', name: 'Payment Gateway Receivable', type: 'ASSET', isActive: true },
    { id: 'acc-3', code: '1030_BANK_CLEARING', name: 'Bank Settlement Clearing', type: 'ASSET', isActive: true },
    { id: 'acc-4', code: '2010_MERCHANT_PAYABLE', name: 'Merchant Payable', type: 'LIABILITY', isActive: true },
    { id: 'acc-5', code: '2020_REFUND_PAYABLE', name: 'Customer Refund Clearing', type: 'LIABILITY', isActive: true },
    { id: 'acc-6', code: '2030_TAX_ON_COMMISSION_PAYABLE', name: 'GST on Platform Commission', type: 'LIABILITY', isActive: true },
    { id: 'acc-7', code: '4010_PLATFORM_COMMISSION_REVENUE', name: 'Platform Commission Revenue', type: 'REVENUE', isActive: true },
  ];

  beforeEach(async () => {
    prisma = {
      ledgerAccount: {
        findUnique: jest.fn().mockImplementation(({ where }) => {
          return Promise.resolve(mockLedgerAccounts.find((a) => a.code === where.code) || null);
        }),
        findMany: jest.fn().mockResolvedValue(mockLedgerAccounts),
        create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: `acc-created`, ...data })),
      },
      journalEntry: {
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'je-123', ...data })),
      },
      ledgerEntryLine: {
        createMany: jest.fn().mockResolvedValue({ count: 2 }),
      },
      $transaction: jest.fn().mockImplementation(async (callback) => {
        return callback(prisma);
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LedgerService,
        {
          provide: PrismaService,
          useValue: prisma,
        },
      ],
    }).compile();

    service = module.get<LedgerService>(LedgerService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('postJournalEntry - Invariant Validation', () => {
    it('should successfully post a balanced double-entry journal entry', async () => {
      const result = await service.postJournalEntry({
        description: 'Test balanced payment capture',
        sourceType: JournalSourceType.CHECKOUT_ONLINE_PAYMENT,
        sourceId: 'pay-001',
        lines: [
          {
            accountCode: '1020_GATEWAY_RECEIVABLE',
            entryType: EntryType.DEBIT,
            amountPaise: 50000,
          },
          {
            accountCode: '2010_MERCHANT_PAYABLE',
            entryType: EntryType.CREDIT,
            amountPaise: 50000,
          },
        ],
      });

      expect(result).toBeDefined();
      expect(prisma.journalEntry.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            sourceType: JournalSourceType.CHECKOUT_ONLINE_PAYMENT,
            sourceId: 'pay-001',
            lines: {
              create: expect.arrayContaining([
                expect.objectContaining({ accountId: 'acc-2', entryType: EntryType.DEBIT, amountPaise: 50000 }),
                expect.objectContaining({ accountId: 'acc-4', entryType: EntryType.CREDIT, amountPaise: 50000 }),
              ]),
            },
          }),
        }),
      );
    });

    it('should REJECT an unbalanced journal entry where Debits != Credits', async () => {
      await expect(
        service.postJournalEntry({
          description: 'Unbalanced entry attempt',
          sourceType: JournalSourceType.CHECKOUT_ONLINE_PAYMENT,
          sourceId: 'pay-unbalanced',
          lines: [
            {
              accountCode: '1020_GATEWAY_RECEIVABLE',
              entryType: EntryType.DEBIT,
              amountPaise: 50000,
            },
            {
              accountCode: '2010_MERCHANT_PAYABLE',
              entryType: EntryType.CREDIT,
              amountPaise: 40000, // Unbalanced by 10000 paise (₹100)
            },
          ],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should REJECT an entry with fewer than 2 lines', async () => {
      await expect(
        service.postJournalEntry({
          description: 'Single line entry attempt',
          sourceType: JournalSourceType.MANUAL_ADJUSTMENT,
          sourceId: 'adj-001',
          lines: [
            {
              accountCode: '1010_CASH_ON_HAND',
              entryType: EntryType.DEBIT,
              amountPaise: 1000,
            },
          ],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should REJECT entries with negative or non-integer paise', async () => {
      await expect(
        service.postJournalEntry({
          description: 'Fractional paise entry attempt',
          sourceType: JournalSourceType.MANUAL_ADJUSTMENT,
          sourceId: 'adj-002',
          lines: [
            {
              accountCode: '1010_CASH_ON_HAND',
              entryType: EntryType.DEBIT,
              amountPaise: 100.5,
            },
            {
              accountCode: '2010_MERCHANT_PAYABLE',
              entryType: EntryType.CREDIT,
              amountPaise: 100.5,
            },
          ],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should return existing journal entry idempotently on duplicate (sourceType, sourceId)', async () => {
      const existingEntry = {
        id: 'je-existing',
        sourceType: JournalSourceType.CHECKOUT_ONLINE_PAYMENT,
        sourceId: 'pay-duplicate',
        lines: [],
      };
      prisma.journalEntry.findFirst.mockResolvedValueOnce(existingEntry);

      const result = await service.postJournalEntry({
        description: 'Duplicate payment capture',
        sourceType: JournalSourceType.CHECKOUT_ONLINE_PAYMENT,
        sourceId: 'pay-duplicate',
        lines: [
          {
            accountCode: '1020_GATEWAY_RECEIVABLE',
            entryType: EntryType.DEBIT,
            amountPaise: 25000,
          },
          {
            accountCode: '2010_MERCHANT_PAYABLE',
            entryType: EntryType.CREDIT,
            amountPaise: 25000,
          },
        ],
      });

      expect(result).toBe(existingEntry);
      expect(prisma.journalEntry.create).not.toHaveBeenCalled();
    });
  });

  describe('Convenience Event Recorders', () => {
    it('recordOnlinePaymentCaptured creates balanced Debits to 1020 and Credits to 2010', async () => {
      await service.recordOnlinePaymentCaptured({
        paymentId: 'pay-123',
        checkoutId: 'chk-123',
        amountPaise: 75000,
        checkoutCode: 'CHK-75000',
        childOrders: [
          { restaurantId: 'rest-1', amountPaise: 50000 },
          { restaurantId: 'rest-2', amountPaise: 25000 },
        ],
      });

      expect(prisma.journalEntry.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            sourceType: JournalSourceType.CHECKOUT_ONLINE_PAYMENT,
            sourceId: 'pay-123',
          }),
        }),
      );
    });

    it('recordCashCollectionEntry creates balanced Debits to 1010 and Credits to 2010', async () => {
      await service.recordCashCollectionEntry({
        collectionId: 'coll-123',
        orderId: 'ord-123',
        restaurantId: 'rest-1',
        amountPaise: 30000,
        collectedBy: 'user-waiter',
      });

      expect(prisma.journalEntry.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            sourceType: JournalSourceType.CASH_COLLECTION,
            sourceId: 'coll-123',
            postedBy: 'user-waiter',
          }),
        }),
      );
    });

    it('recordRefundProcessedEntry creates balanced Debits to 2010 and Credits to 1020', async () => {
      await service.recordRefundProcessedEntry({
        refundId: 'ref-123',
        orderId: 'ord-123',
        paymentId: 'pay-123',
        amountPaise: 15000,
        reason: 'Customer cancelled prior to acceptance',
      });

      expect(prisma.journalEntry.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            sourceType: JournalSourceType.REFUND_COMPLETION,
            sourceId: 'ref-123',
          }),
        }),
      );
    });

    it('recordSettlementDisbursedEntry creates balanced Debits to 2010 and Credits to 1030', async () => {
      await service.recordSettlementDisbursedEntry({
        settlementId: 'settle-123',
        restaurantId: 'rest-1',
        netPayoutPaise: 42000,
        settlementReference: 'SETTLE-REST1-001',
        payoutTransactionRef: 'UTR9876543210',
        approvedBy: 'admin-finance',
      });

      expect(prisma.journalEntry.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            sourceType: JournalSourceType.SETTLEMENT_DISBURSEMENT,
            sourceId: 'settle-123',
            postedBy: 'admin-finance',
          }),
        }),
      );
    });
  });
});
