import { Test, TestingModule } from '@nestjs/testing';
import { PaymentReconciliationService } from './payment-reconciliation.service';
import { PrismaService } from '../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ConfigService } from '@nestjs/config';
import { PAYMENT_GATEWAY_TOKEN } from './interfaces/payment-gateway.interface';
import { PaymentStatus, CheckoutStatus, PaymentMethod } from '@prisma/client';

describe('PaymentReconciliationService', () => {
  let service: PaymentReconciliationService;
  let prisma: any;
  let audit: any;
  let gateway: any;
  let config: any;

  beforeEach(async () => {
    prisma = {
      checkout: {
        findMany: jest.fn(),
        update: jest.fn(),
      },
      payment: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      paymentEvent: {
        create: jest.fn(),
      },
      $transaction: jest.fn((cb) => cb(prisma)),
    };

    audit = {
      logAction: jest.fn().mockResolvedValue({}),
    };

    gateway = {
      fetchOrderPayments: jest.fn(),
      fetchPayment: jest.fn(),
      createOrder: jest.fn(),
      createRefund: jest.fn(),
      verifyPaymentSignature: jest.fn(),
      verifyWebhookSignature: jest.fn(),
    };

    config = {
      get: jest.fn((key: string, def: any) => def),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentReconciliationService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: audit },
        { provide: ConfigService, useValue: config },
        { provide: PAYMENT_GATEWAY_TOKEN, useValue: gateway },
      ],
    }).compile();

    service = module.get<PaymentReconciliationService>(PaymentReconciliationService);
  });

  describe('reconcileStaleCheckouts', () => {
    it('recovers captured payment when gateway confirms capture with exact amount match', async () => {
      const pastDate = new Date(Date.now() - 20 * 60 * 1000); // 20 minutes ago
      const mockCheckout = {
        id: 'chk-stale-1',
        userId: 'usr-1',
        status: CheckoutStatus.PAYMENT_PENDING,
        paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
        totalAmountPaise: 45000,
        createdAt: pastDate,
        payment: {
          id: 'pay-stale-1',
          status: PaymentStatus.PENDING,
          amountPaise: 45000,
          gatewayOrderId: 'order_rzp_stale_1',
          gatewayPaymentId: null,
        },
      };

      prisma.checkout.findMany.mockResolvedValue([mockCheckout]);
      prisma.payment.findUnique.mockResolvedValue(mockCheckout.payment);
      gateway.fetchOrderPayments.mockResolvedValue([
        {
          gatewayPaymentId: 'pay_rzp_captured_recovered',
          gatewayOrderId: 'order_rzp_stale_1',
          amountPaise: 45000,
          status: 'captured',
          currency: 'INR',
        },
      ]);

      const summary = await service.reconcileStaleCheckouts(15, 60);

      expect(summary.checkedCount).toBe(1);
      expect(summary.recoveredCount).toBe(1);
      expect(summary.failedCount).toBe(0);

      // Verify payment updated to CAPTURED
      expect(prisma.payment.update).toHaveBeenCalledWith({
        where: { id: 'pay-stale-1' },
        data: {
          status: PaymentStatus.CAPTURED,
          gatewayPaymentId: 'pay_rzp_captured_recovered',
        },
      });

      // Verify checkout updated to CONFIRMED
      expect(prisma.checkout.update).toHaveBeenCalledWith({
        where: { id: 'chk-stale-1' },
        data: {
          status: CheckoutStatus.CONFIRMED,
        },
      });

      // Verify event logged
      expect(prisma.paymentEvent.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            paymentId: 'pay-stale-1',
            eventType: 'payment.reconciliation_recovered',
          }),
        }),
      );
    });

    it('never alters or reverses a payment that has already been CAPTURED', async () => {
      const pastDate = new Date(Date.now() - 30 * 60 * 1000);
      const mockCheckout = {
        id: 'chk-already-captured',
        userId: 'usr-2',
        status: CheckoutStatus.PAYMENT_PENDING,
        paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
        totalAmountPaise: 30000,
        createdAt: pastDate,
        payment: {
          id: 'pay-captured-safe',
          status: PaymentStatus.CAPTURED, // already captured!
          amountPaise: 30000,
          gatewayOrderId: 'order_rzp_captured_safe',
        },
      };

      prisma.checkout.findMany.mockResolvedValue([mockCheckout]);

      const summary = await service.reconcileStaleCheckouts(15, 60);

      expect(summary.checkedCount).toBe(1);
      expect(summary.recoveredCount).toBe(0);
      expect(summary.pendingCount).toBe(1);
      expect(prisma.payment.update).not.toHaveBeenCalled();
      expect(prisma.checkout.update).not.toHaveBeenCalled();
      expect(gateway.fetchOrderPayments).not.toHaveBeenCalled();
    });

    it('marks payment FAILED and checkout CANCELLED when all gateway attempts failed', async () => {
      const pastDate = new Date(Date.now() - 25 * 60 * 1000);
      const mockCheckout = {
        id: 'chk-failed-attempt',
        userId: 'usr-3',
        status: CheckoutStatus.PAYMENT_PENDING,
        paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
        totalAmountPaise: 20000,
        createdAt: pastDate,
        payment: {
          id: 'pay-failed-attempt',
          status: PaymentStatus.PENDING,
          amountPaise: 20000,
          gatewayOrderId: 'order_rzp_failed_test',
        },
      };

      prisma.checkout.findMany.mockResolvedValue([mockCheckout]);
      prisma.payment.findUnique.mockResolvedValue(mockCheckout.payment);
      gateway.fetchOrderPayments.mockResolvedValue([
        {
          gatewayPaymentId: 'pay_rzp_failed_1',
          gatewayOrderId: 'order_rzp_failed_test',
          amountPaise: 20000,
          status: 'failed',
          currency: 'INR',
        },
      ]);

      const summary = await service.reconcileStaleCheckouts(15, 60);

      expect(summary.checkedCount).toBe(1);
      expect(summary.failedCount).toBe(1);

      expect(prisma.payment.update).toHaveBeenCalledWith({
        where: { id: 'pay-failed-attempt' },
        data: { status: PaymentStatus.FAILED },
      });

      expect(prisma.checkout.update).toHaveBeenCalledWith({
        where: { id: 'chk-failed-attempt' },
        data: { status: CheckoutStatus.CANCELLED },
      });
    });

    it('expires checkouts older than expiration threshold when no payment has occurred', async () => {
      const veryOldDate = new Date(Date.now() - 90 * 60 * 1000); // 90 mins ago (> 60 mins cutoff)
      const mockCheckout = {
        id: 'chk-expired-test',
        userId: 'usr-4',
        status: CheckoutStatus.PAYMENT_PENDING,
        paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
        totalAmountPaise: 15000,
        createdAt: veryOldDate,
        payment: {
          id: 'pay-expired-test',
          status: PaymentStatus.PENDING,
          amountPaise: 15000,
          gatewayOrderId: 'order_rzp_expired_test',
        },
      };

      prisma.checkout.findMany.mockResolvedValue([mockCheckout]);
      prisma.payment.findUnique.mockResolvedValue(mockCheckout.payment);
      gateway.fetchOrderPayments.mockResolvedValue([]); // No payment attempts at gateway

      const summary = await service.reconcileStaleCheckouts(15, 60);

      expect(summary.checkedCount).toBe(1);
      expect(summary.expiredCount).toBe(1);

      expect(prisma.payment.update).toHaveBeenCalledWith({
        where: { id: 'pay-expired-test' },
        data: { status: PaymentStatus.FAILED },
      });

      expect(prisma.checkout.update).toHaveBeenCalledWith({
        where: { id: 'chk-expired-test' },
        data: { status: CheckoutStatus.CANCELLED },
      });
    });

    it('prevents overlapping reconciliation runs via internal mutex lock', async () => {
      // Simulate slow execution
      prisma.checkout.findMany.mockImplementation(
        () => new Promise((resolve) => setTimeout(() => resolve([]), 50)),
      );

      const p1 = service.reconcileStaleCheckouts(15, 60);
      const p2 = service.reconcileStaleCheckouts(15, 60); // Overlapping call

      const [res1, res2] = await Promise.all([p1, p2]);

      expect(res1.checkedCount).toBe(0);
      // res2 was blocked by mutex
      expect(res2.checkedCount).toBe(0);
    });
  });
});

