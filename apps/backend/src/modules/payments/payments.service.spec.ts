import { Test, TestingModule } from '@nestjs/testing';
import { PaymentsService } from './payments.service';
import { PrismaService } from '../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { PAYMENT_GATEWAY_TOKEN } from './interfaces/payment-gateway.interface';
import { PaymentStatus, CheckoutStatus, PaymentMethod } from '@prisma/client';
import { BadRequestException, NotFoundException, UnauthorizedException } from '@nestjs/common';

describe('PaymentsService', () => {
  let service: PaymentsService;
  let prisma: any;
  let audit: any;
  let gateway: any;

  beforeEach(async () => {
    prisma = {
      checkout: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      payment: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
      },
      paymentEvent: {
        findUnique: jest.fn(),
        create: jest.fn(),
      },
      refund: {
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      order: {
        findUnique: jest.fn(),
      },
      $transaction: jest.fn((cb) => cb(prisma)),
    };

    audit = {
      logAction: jest.fn().mockResolvedValue({}),
    };

    gateway = {
      createOrder: jest.fn().mockResolvedValue({
        gatewayOrderId: 'order_rzp_mock123',
        amountPaise: 50000,
        currency: 'INR',
        keyId: 'rzp_test_key',
      }),
      createRefund: jest.fn().mockResolvedValue({
        gatewayRefundId: 'rfnd_mock_123',
        amountPaise: 30000,
        status: 'PROCESSED',
      }),
      verifyPaymentSignature: jest.fn(),
      verifyWebhookSignature: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentsService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: audit },
        { provide: PAYMENT_GATEWAY_TOKEN, useValue: gateway },
      ],
    }).compile();

    service = module.get<PaymentsService>(PaymentsService);
  });

  describe('createPaymentOrder', () => {
    it('creates a gateway order for online checkout', async () => {
      prisma.checkout.findUnique.mockResolvedValue({
        id: 'chk-1',
        userId: 'user-1',
        paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
        totalAmountPaise: 50000,
        checkoutCode: 'YOT-1234',
        payment: { status: PaymentStatus.PENDING },
      });
      prisma.payment.update.mockResolvedValue({});

      const result = await service.createPaymentOrder('chk-1', 'user-1');

      expect(result.gatewayOrderId).toEqual('order_rzp_mock123');
      expect(gateway.createOrder).toHaveBeenCalledWith(
        expect.objectContaining({
          checkoutId: 'chk-1',
          amountPaise: 50000,
        }),
      );
      expect(prisma.payment.update).toHaveBeenCalledWith({
        where: { checkoutId: 'chk-1' },
        data: {
          gatewayOrderId: 'order_rzp_mock123',
          status: PaymentStatus.PENDING,
        },
      });
    });

    it('rejects gateway order creation for CASH checkouts', async () => {
      prisma.checkout.findUnique.mockResolvedValue({
        id: 'chk-1',
        userId: 'user-1',
        paymentMethod: PaymentMethod.CASH,
      });

      await expect(service.createPaymentOrder('chk-1', 'user-1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('throws NotFoundException if checkout belongs to another user', async () => {
      prisma.checkout.findUnique.mockResolvedValue({
        id: 'chk-1',
        userId: 'other-user',
      });

      await expect(service.createPaymentOrder('chk-1', 'user-1')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('verifyPaymentSignature', () => {
    it('captures payment and confirms checkout when signature is valid', async () => {
      prisma.payment.findUnique.mockResolvedValue({
        id: 'pay-1',
        checkoutId: 'chk-1',
        gatewayOrderId: 'order_rzp_123',
        amountPaise: 50000,
        checkout: { userId: 'user-1' },
      });
      gateway.verifyPaymentSignature.mockReturnValue(true);

      const result = await service.verifyPaymentSignature('user-1', {
        checkoutId: 'chk-1',
        gatewayOrderId: 'order_rzp_123',
        gatewayPaymentId: 'pay_rzp_456',
        gatewaySignature: 'valid_sig',
      });

      expect(result.success).toBe(true);
      expect(result.status).toEqual(PaymentStatus.CAPTURED);
      expect(prisma.payment.update).toHaveBeenCalledWith({
        where: { id: 'pay-1' },
        data: expect.objectContaining({
          status: PaymentStatus.CAPTURED,
          gatewayPaymentId: 'pay_rzp_456',
          gatewaySignature: 'valid_sig',
        }),
      });
      expect(prisma.checkout.update).toHaveBeenCalledWith({
        where: { id: 'chk-1' },
        data: { status: CheckoutStatus.CONFIRMED },
      });
    });

    it('rejects capture and throws BadRequestException when signature is invalid', async () => {
      prisma.payment.findUnique.mockResolvedValue({
        id: 'pay-1',
        checkoutId: 'chk-1',
        gatewayOrderId: 'order_rzp_123',
        checkout: { userId: 'user-1' },
      });
      gateway.verifyPaymentSignature.mockReturnValue(false);

      await expect(
        service.verifyPaymentSignature('user-1', {
          checkoutId: 'chk-1',
          gatewayOrderId: 'order_rzp_123',
          gatewayPaymentId: 'pay_rzp_456',
          gatewaySignature: 'invalid_sig',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.payment.update).not.toHaveBeenCalled();
    });
  });

  describe('processWebhook', () => {
    const rawPayload = JSON.stringify({
      id: 'evt_12345',
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_999',
            order_id: 'order_rzp_123',
          },
        },
      },
    });

    it('processes payment.captured webhook and updates payment to CAPTURED', async () => {
      gateway.verifyWebhookSignature.mockReturnValue(true);
      prisma.paymentEvent.findUnique.mockResolvedValue(null);
      prisma.payment.findFirst.mockResolvedValue({
        id: 'pay-1',
        checkoutId: 'chk-1',
        gatewayOrderId: 'order_rzp_123',
      });

      const result = await service.processWebhook(rawPayload, 'valid_sig');

      expect(result.received).toBe(true);
      expect(result.processed).toBe(true);
      expect(prisma.paymentEvent.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          gatewayEventId: 'evt_12345',
          eventType: 'payment.captured',
        }),
      });
      expect(prisma.payment.update).toHaveBeenCalledWith({
        where: { id: 'pay-1' },
        data: expect.objectContaining({ status: PaymentStatus.CAPTURED }),
      });
    });

    it('handles duplicate webhook events idempotently without re-executing updates', async () => {
      gateway.verifyWebhookSignature.mockReturnValue(true);
      prisma.paymentEvent.findUnique.mockResolvedValue({ id: 'existing-event' });

      const result = await service.processWebhook(rawPayload, 'valid_sig');

      expect(result.received).toBe(true);
      expect(result.idempotent).toBe(true);
      expect(prisma.payment.update).not.toHaveBeenCalled();
    });

    it('rejects webhooks with invalid signature with UnauthorizedException', async () => {
      gateway.verifyWebhookSignature.mockReturnValue(false);

      await expect(service.processWebhook(rawPayload, 'bad_sig')).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('initiateOrderRefund', () => {
    it('successfully initiates and records a refund for captured online payment', async () => {
      const mockOrder = {
        id: 'ord-101',
        orderNumber: 'ORD-101',
        totalAmountPaise: 30000,
        checkout: {
          payment: {
            id: 'pay-1',
            status: PaymentStatus.CAPTURED,
            paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
            gatewayPaymentId: 'pay_rzp_live123',
            amountPaise: 50000,
          },
        },
      };
      prisma.order.findUnique.mockResolvedValue(mockOrder);
      prisma.refund.findFirst.mockResolvedValue(null);
      prisma.refund.findMany.mockResolvedValue([]);
      prisma.refund.create.mockResolvedValue({ id: 'ref-1', status: 'INITIATED' });
      prisma.refund.update.mockResolvedValue({
        id: 'ref-1',
        gatewayRefundId: 'rfnd_mock_123',
        status: 'PROCESSED',
        amountPaise: 30000,
      });

      const result = await service.initiateOrderRefund('ord-101', 30000, 'Customer cancelled', 'user-1');

      expect(result.success).toBe(true);
      expect(result.refund.status).toBe('PROCESSED');
      expect(gateway.createRefund).toHaveBeenCalledWith(
        expect.objectContaining({
          gatewayPaymentId: 'pay_rzp_live123',
          amountPaise: 30000,
          reason: 'Customer cancelled',
          idempotencyKey: 'ref-1',
        }),
      );
      expect(audit.logAction).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'REFUND_PROCESSED',
          resourceId: 'ref-1',
        }),
      );
    });

    it('skips refund for Cash payment method without calling gateway', async () => {
      const mockOrder = {
        id: 'ord-101',
        checkout: {
          payment: {
            id: 'pay-1',
            paymentMethod: PaymentMethod.CASH,
            status: PaymentStatus.PENDING_CASH_COLLECTION,
          },
        },
      };
      prisma.order.findUnique.mockResolvedValue(mockOrder);

      const result = await service.initiateOrderRefund('ord-101', 30000, 'Cancelled', 'user-1');

      expect(result.skipped).toBe(true);
      expect(gateway.createRefund).not.toHaveBeenCalled();
    });

    it('prevents duplicate refund if an active refund already exists for the order', async () => {
      const mockOrder = {
        id: 'ord-101',
        checkout: {
          payment: {
            id: 'pay-1',
            status: PaymentStatus.CAPTURED,
            paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
            gatewayPaymentId: 'pay_rzp_live123',
            amountPaise: 50000,
          },
        },
      };
      prisma.order.findUnique.mockResolvedValue(mockOrder);
      prisma.refund.findFirst.mockResolvedValue({
        id: 'ref-existing',
        status: 'PROCESSED',
      });

      const result = await service.initiateOrderRefund('ord-101', 30000, 'Duplicate try', 'user-1');

      expect(result.skipped).toBe(true);
      expect(result.reason).toContain('already initiated or processed');
      expect(gateway.createRefund).not.toHaveBeenCalled();
    });

    it('rejects refund if requested amount exceeds remaining captured balance', async () => {
      const mockOrder = {
        id: 'ord-101',
        checkout: {
          payment: {
            id: 'pay-1',
            status: PaymentStatus.CAPTURED,
            paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
            gatewayPaymentId: 'pay_rzp_live123',
            amountPaise: 50000,
          },
        },
      };
      prisma.order.findUnique.mockResolvedValue(mockOrder);
      prisma.refund.findFirst.mockResolvedValue(null);
      prisma.refund.findMany.mockResolvedValue([
        { id: 'ref-prev', amountPaise: 40000, status: 'PROCESSED' },
      ]);

      await expect(
        service.initiateOrderRefund('ord-101', 20000, 'Exceeds balance', 'user-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('marks refund as FAILED and allows subsequent retry when payment gateway rejects request', async () => {
      const mockOrder = {
        id: 'ord-102',
        orderNumber: 'ORD-102',
        totalAmountPaise: 25000,
        checkout: {
          payment: {
            id: 'pay-2',
            status: PaymentStatus.CAPTURED,
            paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
            gatewayPaymentId: 'pay_rzp_live456',
            amountPaise: 25000,
          },
        },
      };
      prisma.order.findUnique.mockResolvedValue(mockOrder);
      prisma.refund.findFirst.mockResolvedValue(null);
      prisma.refund.findMany.mockResolvedValue([]);
      prisma.refund.create.mockResolvedValue({ id: 'ref-fail-1', status: 'INITIATED' });
      prisma.refund.update.mockResolvedValue({ id: 'ref-fail-1', status: 'FAILED' });

      gateway.createRefund.mockRejectedValueOnce(new Error('Gateway 400: Account rejected by bank'));

      await expect(
        service.initiateOrderRefund('ord-102', 25000, 'Customer cancelled', 'user-1'),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.refund.update).toHaveBeenCalledWith({
        where: { id: 'ref-fail-1' },
        data: { status: 'FAILED' },
      });
    });

    it('does not count FAILED refunds when calculating remaining refundable balance', async () => {
      const mockOrder = {
        id: 'ord-103',
        orderNumber: 'ORD-103',
        totalAmountPaise: 20000,
        checkout: {
          payment: {
            id: 'pay-3',
            status: PaymentStatus.CAPTURED,
            paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
            gatewayPaymentId: 'pay_rzp_live789',
            amountPaise: 50000,
          },
        },
      };
      prisma.order.findUnique.mockResolvedValue(mockOrder);
      prisma.refund.findFirst.mockResolvedValue(null);
      // Active refunds only contains 1 processed refund of ₹200; failed refunds are filtered out
      prisma.refund.findMany.mockResolvedValue([
        { id: 'ref-processed', amountPaise: 20000, status: 'PROCESSED' },
      ]);
      prisma.refund.create.mockResolvedValue({ id: 'ref-retry', status: 'INITIATED' });
      prisma.refund.update.mockResolvedValue({ id: 'ref-retry', status: 'PROCESSED', amountPaise: 20000 });

      const result = await service.initiateOrderRefund('ord-103', 20000, 'Retry after failure', 'user-1');

      expect(result.success).toBe(true);
      expect(result.refund.status).toBe('PROCESSED');
    });

    it('correctly handles simultaneous refund requests by serializing reservations inside transaction', async () => {
      const mockOrder1 = {
        id: 'ord-child-1',
        totalAmountPaise: 30000,
        checkout: {
          payment: {
            id: 'pay-shared',
            status: PaymentStatus.CAPTURED,
            paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
            gatewayPaymentId: 'pay_rzp_live999',
            amountPaise: 50000,
          },
        },
      };
      const mockOrder2 = {
        id: 'ord-child-2',
        totalAmountPaise: 30000,
        checkout: {
          payment: {
            id: 'pay-shared',
            status: PaymentStatus.CAPTURED,
            paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
            gatewayPaymentId: 'pay_rzp_live999',
            amountPaise: 50000,
          },
        },
      };

      // First call succeeds reserving ₹300
      prisma.order.findUnique.mockResolvedValueOnce(mockOrder1);
      prisma.refund.findFirst.mockResolvedValueOnce(null);
      prisma.refund.findMany.mockResolvedValueOnce([]);
      prisma.refund.create.mockResolvedValueOnce({ id: 'ref-sim-1', status: 'INITIATED' });
      prisma.refund.update.mockResolvedValueOnce({ id: 'ref-sim-1', status: 'PROCESSED', amountPaise: 30000 });

      const res1 = await service.initiateOrderRefund('ord-child-1', 30000, 'Order 1 cancelled', 'user-1');
      expect(res1.success).toBe(true);

      // Second simultaneous call for Order 2: finds prior reservation of ₹300, remaining balance is ₹200, so ₹300 exceeds
      prisma.order.findUnique.mockResolvedValueOnce(mockOrder2);
      prisma.refund.findFirst.mockResolvedValueOnce(null);
      prisma.refund.findMany.mockResolvedValueOnce([{ id: 'ref-sim-1', amountPaise: 30000, status: 'INITIATED' }]);

      await expect(
        service.initiateOrderRefund('ord-child-2', 30000, 'Order 2 cancelled', 'user-1'),
      ).rejects.toThrow(/exceeds remaining refundable balance/);
    });

    it('safely handles gateway network timeout and retries with stable idempotency identity', async () => {
      const mockOrder = {
        id: 'ord-retry-test',
        orderNumber: 'ORD-TIMEOUT-001',
        checkoutId: 'chk-timeout-001',
        totalAmountPaise: 25000,
        checkout: {
          payment: {
            id: 'pay-parent-timeout',
            status: PaymentStatus.CAPTURED,
            paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
            gatewayPaymentId: 'pay_rzp_timeout_test',
            amountPaise: 50000,
          },
        },
      };

      // STEP 1 & 2: First attempt reserves in DB, gateway request times out
      prisma.order.findUnique.mockResolvedValue(mockOrder);
      prisma.refund.findFirst.mockResolvedValueOnce(null); // No existing refund initially
      prisma.refund.findMany.mockResolvedValueOnce([]); // Full balance available
      prisma.refund.create.mockResolvedValueOnce({
        id: 'ref-uuid-stable-123',
        status: 'INITIATED',
        amountPaise: 25000,
      });

      const timeoutError: any = new Error('Gateway network connection timed out');
      timeoutError.code = 'ETIMEDOUT';
      gateway.createRefund.mockRejectedValueOnce(timeoutError);

      // Attempt 1 should throw timeout exception and NOT mark as FAILED (remains INITIATED)
      await expect(
        service.initiateOrderRefund('ord-retry-test', 25000, 'Order cancelled', 'staff-1'),
      ).rejects.toThrow(/timed out.*remains in INITIATED state/i);

      // Confirm status update to FAILED was NOT called for timeout
      expect(prisma.refund.update).not.toHaveBeenCalledWith(
        expect.objectContaining({
          data: { status: 'FAILED' },
        }),
      );

      // STEP 3 & 4: Application retries the refund
      // The DB now returns the existing INITIATED refund record
      prisma.refund.findFirst.mockResolvedValueOnce({
        id: 'ref-uuid-stable-123',
        orderId: 'ord-retry-test',
        paymentId: 'pay-parent-timeout',
        amountPaise: 25000,
        status: 'INITIATED',
      });
      // Gateway succeeds on retry
      gateway.createRefund.mockResolvedValueOnce({
        gatewayRefundId: 'rfnd_rzp_reconciled_999',
        amountPaise: 25000,
        status: 'PROCESSED',
      });
      prisma.refund.update.mockResolvedValueOnce({
        id: 'ref-uuid-stable-123',
        gatewayRefundId: 'rfnd_rzp_reconciled_999',
        status: 'PROCESSED',
        amountPaise: 25000,
      });

      const retryResult = await service.initiateOrderRefund('ord-retry-test', 25000, 'Order cancelled', 'staff-1');

      // VERIFICATIONS:
      // 1. Stable idempotency identity derivation: create was called only ONCE (not twice)
      expect(prisma.refund.create).toHaveBeenCalledTimes(1);
      // 2. Retry passed the EXACT same reservation ID to the gateway as idempotencyKey
      expect(gateway.createRefund).toHaveBeenLastCalledWith(
        expect.objectContaining({
          gatewayPaymentId: 'pay_rzp_timeout_test',
          amountPaise: 25000,
          idempotencyKey: 'ref-uuid-stable-123',
        }),
      );
      // 3. Retry succeeded with isRetry flag and updated to PROCESSED
      expect(retryResult.success).toBe(true);
      expect(retryResult.isRetry).toBe(true);
      expect(retryResult.refund.status).toBe('PROCESSED');
      expect(retryResult.refund.gatewayRefundId).toBe('rfnd_rzp_reconciled_999');

      // STEP 5: Third subsequent call after PROCESSED returns skipped without gateway call
      prisma.refund.findFirst.mockResolvedValueOnce({
        id: 'ref-uuid-stable-123',
        orderId: 'ord-retry-test',
        status: 'PROCESSED',
        amountPaise: 25000,
      });
      const thirdCallResult = await service.initiateOrderRefund('ord-retry-test', 25000, 'Order cancelled', 'staff-1');
      expect(thirdCallResult.skipped).toBe(true);
      expect(gateway.createRefund).toHaveBeenCalledTimes(2); // Only the 2 prior attempts, no 3rd call
    });
  });
});

