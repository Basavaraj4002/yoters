import { Test, TestingModule } from '@nestjs/testing';
import { OrdersService } from './orders.service';
import { PrismaService } from '../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { PaymentsService } from '../payments/payments.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  OrderStatus,
  FulfilmentType,
  CheckoutStatus,
  PaymentMethod,
  PaymentStatus,
  UserRole,
} from '@prisma/client';
import {
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';

describe('Phase 5.3 — Order Management & Cash Collection Engine', () => {
  let service: OrdersService;
  let prisma: any;
  let audit: any;
  let paymentsService: any;

  beforeEach(async () => {
    prisma = {
      order: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      checkout: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      payment: {
        update: jest.fn(),
      },
      cashCollection: {
        findMany: jest.fn(),
        create: jest.fn(),
      },
      orderStatusEvent: {
        create: jest.fn(),
      },
      user: {
        findUnique: jest.fn(),
      },
      restaurantUser: {
        findUnique: jest.fn(),
      },
      $queryRaw: jest.fn().mockResolvedValue([]),
      $transaction: jest.fn(async (cb) => cb(prisma)),
    };

    audit = {
      logAction: jest.fn().mockResolvedValue({}),
    };

    paymentsService = {
      initiateOrderRefund: jest.fn().mockResolvedValue({ success: true }),
    };

    const mockNotificationsService = {
      notifyCheckoutCreated: jest.fn().mockResolvedValue(true),
      notifyOrderAccepted: jest.fn().mockResolvedValue(true),
      notifyOrderRejected: jest.fn().mockResolvedValue(true),
      notifyOrderPreparing: jest.fn().mockResolvedValue(true),
      notifyOrderReadyForPickup: jest.fn().mockResolvedValue(true),
      notifyOrderOutForDelivery: jest.fn().mockResolvedValue(true),
      notifyOrderFulfilled: jest.fn().mockResolvedValue(true),
      notifyOrderCancelledByCustomer: jest.fn().mockResolvedValue(true),
      notifyParentCheckoutStatus: jest.fn().mockResolvedValue(true),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: audit },
        { provide: PaymentsService, useValue: paymentsService },
        { provide: NotificationsService, useValue: mockNotificationsService },
      ],
    }).compile();

    service = module.get<OrdersService>(OrdersService);
  });

  // =========================================================================
  // 1. ACCEPT ORDER
  // =========================================================================
  describe('Requirement 1: Accept order', () => {
    it('accepts PLACED order, records ready estimation, logs status event and audit trail', async () => {
      const mockOrder = {
        id: 'ord-101',
        checkoutId: 'chk-1',
        restaurantId: 'rest-1',
        status: OrderStatus.PLACED,
        totalAmountPaise: 45000,
      };
      prisma.order.findUnique.mockResolvedValue(mockOrder);
      prisma.order.update.mockResolvedValue({
        ...mockOrder,
        status: OrderStatus.ACCEPTED,
        estimatedReadyAt: new Date(),
      });
      prisma.checkout.findUnique.mockResolvedValue({
        id: 'chk-1',
        status: CheckoutStatus.CONFIRMED,
      });
      prisma.order.findMany.mockResolvedValue([
        { id: 'ord-101', status: OrderStatus.ACCEPTED },
      ]);

      const result = await service.acceptOrder('rest-1', 'ord-101', 'staff-1', {
        estimatedReadyMinutes: 25,
      });

      expect(result.status).toBe(OrderStatus.ACCEPTED);
      expect(prisma.orderStatusEvent.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            orderId: 'ord-101',
            previousStatus: OrderStatus.PLACED,
            newStatus: OrderStatus.ACCEPTED,
            actorId: 'staff-1',
          }),
        }),
      );
      expect(audit.logAction).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'ORDER_ACCEPTED_BY_RESTAURANT',
          resourceId: 'ord-101',
        }),
      );
    });
  });

  // =========================================================================
  // 2. REJECT ORDER
  // =========================================================================
  describe('Requirement 2: Reject order', () => {
    it('rejects PLACED order with structured reason, logs event and initiates child refund', async () => {
      const mockOrder = {
        id: 'ord-102',
        checkoutId: 'chk-1',
        restaurantId: 'rest-1',
        status: OrderStatus.PLACED,
        totalAmountPaise: 35000,
      };
      prisma.order.findUnique.mockResolvedValue(mockOrder);
      prisma.order.update.mockResolvedValue({
        ...mockOrder,
        status: OrderStatus.REJECTED,
        rejectionReason: 'Kitchen equipment failure',
      });
      prisma.checkout.findUnique.mockResolvedValue({
        id: 'chk-1',
        status: CheckoutStatus.CONFIRMED,
      });
      prisma.order.findMany.mockResolvedValue([
        { id: 'ord-102', status: OrderStatus.REJECTED },
      ]);

      const result = await service.rejectOrder('rest-1', 'ord-102', 'staff-1', {
        reason: 'Kitchen equipment failure',
      });

      expect(result.status).toBe(OrderStatus.REJECTED);
      expect(prisma.orderStatusEvent.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            orderId: 'ord-102',
            previousStatus: OrderStatus.PLACED,
            newStatus: OrderStatus.REJECTED,
            notes: 'Kitchen equipment failure',
          }),
        }),
      );
      expect(paymentsService.initiateOrderRefund).toHaveBeenCalledWith(
        'ord-102',
        35000,
        'Order rejected by restaurant: Kitchen equipment failure',
        'staff-1',
        undefined,
      );
    });
  });

  // =========================================================================
  // 3. START PREPARATION
  // =========================================================================
  describe('Requirement 3: Start preparation', () => {
    it('advances status from ACCEPTED to PREPARING', async () => {
      const mockOrder = {
        id: 'ord-103',
        checkoutId: 'chk-1',
        restaurantId: 'rest-1',
        status: OrderStatus.ACCEPTED,
      };
      prisma.order.findUnique.mockResolvedValue(mockOrder);
      prisma.order.update.mockResolvedValue({
        ...mockOrder,
        status: OrderStatus.PREPARING,
      });
      prisma.checkout.findUnique.mockResolvedValue({ id: 'chk-1', status: CheckoutStatus.CONFIRMED });
      prisma.order.findMany.mockResolvedValue([{ id: 'ord-103', status: OrderStatus.PREPARING }]);

      const result = await service.updateRestaurantOrderStatus(
        'rest-1',
        'ord-103',
        'staff-1',
        OrderStatus.PREPARING,
      );

      expect(result.status).toBe(OrderStatus.PREPARING);
      expect(prisma.orderStatusEvent.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            previousStatus: OrderStatus.ACCEPTED,
            newStatus: OrderStatus.PREPARING,
          }),
        }),
      );
    });
  });

  // =========================================================================
  // 4. MARK READY
  // =========================================================================
  describe('Requirement 4: Mark ready', () => {
    it('advances status from PREPARING to READY_FOR_PICKUP', async () => {
      const mockOrder = {
        id: 'ord-104',
        checkoutId: 'chk-1',
        restaurantId: 'rest-1',
        status: OrderStatus.PREPARING,
      };
      prisma.order.findUnique.mockResolvedValue(mockOrder);
      prisma.order.update.mockResolvedValue({
        ...mockOrder,
        status: OrderStatus.READY_FOR_PICKUP,
      });
      prisma.checkout.findUnique.mockResolvedValue({ id: 'chk-1', status: CheckoutStatus.CONFIRMED });
      prisma.order.findMany.mockResolvedValue([{ id: 'ord-104', status: OrderStatus.READY_FOR_PICKUP }]);

      const result = await service.updateRestaurantOrderStatus(
        'rest-1',
        'ord-104',
        'staff-1',
        OrderStatus.READY_FOR_PICKUP,
      );

      expect(result.status).toBe(OrderStatus.READY_FOR_PICKUP);
    });
  });

  // =========================================================================
  // 5. MARK FULFILLED
  // =========================================================================
  describe('Requirement 5: Mark fulfilled', () => {
    it('advances status from READY_FOR_PICKUP through SERVED to FULFILLED for DINE_IN', async () => {
      const mockOrder = {
        id: 'ord-105',
        checkoutId: 'chk-1',
        restaurantId: 'rest-1',
        status: OrderStatus.READY_FOR_PICKUP,
      };
      prisma.order.findUnique.mockResolvedValue(mockOrder);
      prisma.order.update.mockResolvedValue({
        ...mockOrder,
        status: OrderStatus.SERVED,
      });
      prisma.checkout.findUnique.mockResolvedValue({ id: 'chk-1', status: CheckoutStatus.CONFIRMED });
      prisma.order.findMany.mockResolvedValue([{ id: 'ord-105', status: OrderStatus.SERVED }]);

      const served = await service.updateRestaurantOrderStatus(
        'rest-1',
        'ord-105',
        'staff-1',
        OrderStatus.SERVED,
      );
      expect(served.status).toBe(OrderStatus.SERVED);

      // Now advance SERVED -> FULFILLED
      prisma.order.findUnique.mockResolvedValue({
        ...mockOrder,
        status: OrderStatus.SERVED,
      });
      prisma.order.update.mockResolvedValue({
        ...mockOrder,
        status: OrderStatus.FULFILLED,
      });
      prisma.order.findMany.mockResolvedValue([{ id: 'ord-105', status: OrderStatus.FULFILLED }]);

      const fulfilled = await service.updateRestaurantOrderStatus(
        'rest-1',
        'ord-105',
        'staff-1',
        OrderStatus.FULFILLED,
      );
      expect(fulfilled.status).toBe(OrderStatus.FULFILLED);
    });

    it('advances status directly from READY_FOR_PICKUP to FULFILLED for TAKEAWAY', async () => {
      const mockOrder = {
        id: 'ord-106',
        checkoutId: 'chk-1',
        restaurantId: 'rest-1',
        status: OrderStatus.READY_FOR_PICKUP,
      };
      prisma.order.findUnique.mockResolvedValue(mockOrder);
      prisma.order.update.mockResolvedValue({
        ...mockOrder,
        status: OrderStatus.FULFILLED,
      });
      prisma.checkout.findUnique.mockResolvedValue({ id: 'chk-1', status: CheckoutStatus.CONFIRMED });
      prisma.order.findMany.mockResolvedValue([{ id: 'ord-106', status: OrderStatus.FULFILLED }]);

      const result = await service.updateRestaurantOrderStatus(
        'rest-1',
        'ord-106',
        'staff-1',
        OrderStatus.FULFILLED,
      );
      expect(result.status).toBe(OrderStatus.FULFILLED);
    });
  });

  // =========================================================================
  // 6. UNAUTHORIZED RESTAURANT ACCESS
  // =========================================================================
  describe('Requirement 6: Unauthorized restaurant access', () => {
    it('throws NotFoundException when staff from Restaurant A tries to accept order from Restaurant B', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'ord-107',
        restaurantId: 'rest-B',
        status: OrderStatus.PLACED,
      });

      await expect(
        service.acceptOrder('rest-A', 'ord-107', 'staff-A'),
      ).rejects.toThrow(NotFoundException);
    });

    it('throws ForbiddenException when staff without membership attempts cash collection', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'ord-107',
        restaurantId: 'rest-B',
        status: OrderStatus.FULFILLED,
        checkout: { paymentMethod: PaymentMethod.CASH },
      });
      prisma.user.findUnique.mockResolvedValue({
        id: 'staff-A',
        role: UserRole.RESTAURANT_STAFF,
      });
      prisma.restaurantUser.findUnique.mockResolvedValue(null); // No membership in rest-B

      await expect(
        service.recordCashCollection('ord-107', 'staff-A'),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // =========================================================================
  // 7. CUSTOMER OWNERSHIP ISOLATION
  // =========================================================================
  describe('Requirement 7: Customer ownership isolation', () => {
    it('throws NotFoundException when customer attempts to access another user order', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'ord-108',
        userId: 'victim-user',
        status: OrderStatus.PLACED,
      });

      await expect(
        service.getOrderById('ord-108', 'attacker-user'),
      ).rejects.toThrow(NotFoundException);
    });

    it('throws NotFoundException when customer attempts to cancel another user order', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'ord-108',
        userId: 'victim-user',
        status: OrderStatus.PLACED,
      });

      await expect(
        service.cancelOrder('ord-108', 'attacker-user'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // =========================================================================
  // 8. CANCELLATION BEFORE ACCEPTANCE
  // =========================================================================
  describe('Requirement 8: Cancellation before acceptance', () => {
    it('allows customer to cancel an order in PLACED state and triggers full refund', async () => {
      const mockOrder = {
        id: 'ord-109',
        userId: 'user-1',
        checkoutId: 'chk-1',
        restaurantId: 'rest-1',
        status: OrderStatus.PLACED,
        totalAmountPaise: 60000,
      };
      prisma.order.findUnique.mockResolvedValue(mockOrder);
      prisma.order.update.mockResolvedValue({
        ...mockOrder,
        status: OrderStatus.CANCELLED_BY_CUSTOMER,
      });
      prisma.checkout.findUnique.mockResolvedValue({
        id: 'chk-1',
        status: CheckoutStatus.CONFIRMED,
      });
      prisma.order.findMany.mockResolvedValue([
        { id: 'ord-109', status: OrderStatus.CANCELLED_BY_CUSTOMER },
      ]);

      const result = await service.cancelOrder('ord-109', 'user-1', '192.168.1.1');

      expect(result.message).toBe('Order cancelled successfully');
      expect(result.order.status).toBe(OrderStatus.CANCELLED_BY_CUSTOMER);
      expect(paymentsService.initiateOrderRefund).toHaveBeenCalledWith(
        'ord-109',
        60000,
        expect.stringContaining('cancelled by customer'),
        'user-1',
        '192.168.1.1',
      );
    });
  });

  // =========================================================================
  // 9. CANCELLATION AFTER ACCEPTANCE BLOCKED
  // =========================================================================
  describe('Requirement 9: Cancellation after acceptance blocked', () => {
    it('blocks cancellation with HTTP 400 when status is ACCEPTED', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'ord-110',
        userId: 'user-1',
        status: OrderStatus.ACCEPTED,
        restaurantId: 'rest-1',
      });

      await expect(service.cancelOrder('ord-110', 'user-1')).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.cancelOrder('ord-110', 'user-1')).rejects.toThrow(
        /Cancellations are only permitted before restaurant acceptance/,
      );
    });

    it('blocks cancellation when status is PREPARING or READY_FOR_PICKUP', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'ord-111',
        userId: 'user-1',
        status: OrderStatus.PREPARING,
        restaurantId: 'rest-1',
      });

      await expect(service.cancelOrder('ord-111', 'user-1')).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  // =========================================================================
  // 10. INVALID STATE TRANSITIONS
  // =========================================================================
  describe('Requirement 10: Invalid state transitions', () => {
    it('rejects illegal transition from PLACED directly to FULFILLED', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'ord-112',
        restaurantId: 'rest-1',
        status: OrderStatus.PLACED,
      });

      await expect(
        service.updateRestaurantOrderStatus(
          'rest-1',
          'ord-112',
          'staff-1',
          OrderStatus.FULFILLED,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects transitioning from terminal state FULFILLED', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'ord-113',
        restaurantId: 'rest-1',
        status: OrderStatus.FULFILLED,
      });

      await expect(
        service.updateRestaurantOrderStatus(
          'rest-1',
          'ord-113',
          'staff-1',
          OrderStatus.PREPARING,
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // =========================================================================
  // 11. PARENT STATUS AGGREGATION
  // =========================================================================
  describe('Requirement 11: Parent status aggregation', () => {
    it('aggregates parent status to COMPLETED when all child orders are FULFILLED', async () => {
      prisma.checkout.findUnique.mockResolvedValue({
        id: 'chk-multi',
        status: CheckoutStatus.CONFIRMED,
      });
      prisma.order.findMany.mockResolvedValue([
        { id: 'ord-A', status: OrderStatus.FULFILLED },
        { id: 'ord-B', status: OrderStatus.FULFILLED },
      ]);

      const status = await service.synchronizeParentCheckoutStatus(prisma, 'chk-multi');

      expect(status).toBe(CheckoutStatus.COMPLETED);
      expect(prisma.checkout.update).toHaveBeenCalledWith({
        where: { id: 'chk-multi' },
        data: { status: CheckoutStatus.COMPLETED },
      });
    });

    it('aggregates parent status to CANCELLED when all child orders are CANCELLED_BY_CUSTOMER', async () => {
      prisma.checkout.findUnique.mockResolvedValue({
        id: 'chk-multi',
        status: CheckoutStatus.CONFIRMED,
      });
      prisma.order.findMany.mockResolvedValue([
        { id: 'ord-A', status: OrderStatus.CANCELLED_BY_CUSTOMER },
        { id: 'ord-B', status: OrderStatus.CANCELLED_BY_CUSTOMER },
      ]);

      const status = await service.synchronizeParentCheckoutStatus(prisma, 'chk-multi');

      expect(status).toBe(CheckoutStatus.CANCELLED);
    });

    it('aggregates parent status to REJECTED when all child orders are REJECTED', async () => {
      prisma.checkout.findUnique.mockResolvedValue({
        id: 'chk-multi',
        status: CheckoutStatus.CONFIRMED,
      });
      prisma.order.findMany.mockResolvedValue([
        { id: 'ord-A', status: OrderStatus.REJECTED },
        { id: 'ord-B', status: OrderStatus.REJECTED },
      ]);

      const status = await service.synchronizeParentCheckoutStatus(prisma, 'chk-multi');

      expect(status).toBe(CheckoutStatus.REJECTED);
    });
  });

  // =========================================================================
  // 12. PARTIAL CHILD REJECTION
  // =========================================================================
  describe('Requirement 12: Partial child rejection', () => {
    it('sets parent to PARTIALLY_ACCEPTED when 1 child is rejected and 1 is active, without cancelling the active one', async () => {
      prisma.checkout.findUnique.mockResolvedValue({
        id: 'chk-multi',
        status: CheckoutStatus.CONFIRMED,
      });
      prisma.order.findMany.mockResolvedValue([
        { id: 'ord-A', status: OrderStatus.REJECTED },
        { id: 'ord-B', status: OrderStatus.ACCEPTED },
      ]);

      const status = await service.synchronizeParentCheckoutStatus(prisma, 'chk-multi');

      expect(status).toBe(CheckoutStatus.PARTIALLY_ACCEPTED);
      expect(prisma.checkout.update).toHaveBeenCalledWith({
        where: { id: 'chk-multi' },
        data: { status: CheckoutStatus.PARTIALLY_ACCEPTED },
      });
    });
  });

  // =========================================================================
  // 13. PARTIAL CHILD COMPLETION
  // =========================================================================
  describe('Requirement 13: Partial child completion', () => {
    it('sets parent to PARTIALLY_COMPLETED when 1 child is fulfilled and 1 is still preparing', async () => {
      prisma.checkout.findUnique.mockResolvedValue({
        id: 'chk-multi',
        status: CheckoutStatus.CONFIRMED,
      });
      prisma.order.findMany.mockResolvedValue([
        { id: 'ord-A', status: OrderStatus.FULFILLED },
        { id: 'ord-B', status: OrderStatus.PREPARING },
      ]);

      const status = await service.synchronizeParentCheckoutStatus(prisma, 'chk-multi');

      expect(status).toBe(CheckoutStatus.PARTIALLY_COMPLETED);
      expect(prisma.checkout.update).toHaveBeenCalledWith({
        where: { id: 'chk-multi' },
        data: { status: CheckoutStatus.PARTIALLY_COMPLETED },
      });
    });

    it('sets parent to PARTIALLY_COMPLETED when 1 child is fulfilled and 1 was rejected', async () => {
      prisma.checkout.findUnique.mockResolvedValue({
        id: 'chk-multi',
        status: CheckoutStatus.CONFIRMED,
      });
      prisma.order.findMany.mockResolvedValue([
        { id: 'ord-A', status: OrderStatus.FULFILLED },
        { id: 'ord-B', status: OrderStatus.REJECTED },
      ]);

      const status = await service.synchronizeParentCheckoutStatus(prisma, 'chk-multi');

      expect(status).toBe(CheckoutStatus.PARTIALLY_COMPLETED);
    });
  });

  // =========================================================================
  // 14. CONCURRENT CHILD UPDATES & ROW-LEVEL LOCKING
  // =========================================================================
  describe('Requirement 14: Concurrent child updates & transaction safety', () => {
    it('prevents customer cancellation when kitchen accepted during race condition', async () => {
      // First read saw PLACED
      prisma.order.findUnique
        .mockResolvedValueOnce({
          id: 'ord-race',
          userId: 'user-1',
          status: OrderStatus.PLACED,
          restaurantId: 'rest-1',
        })
        // Second read inside transaction under row lock sees ACCEPTED
        .mockResolvedValueOnce({
          id: 'ord-race',
          userId: 'user-1',
          status: OrderStatus.ACCEPTED,
          restaurantId: 'rest-1',
        });

      await expect(service.cancelOrder('ord-race', 'user-1')).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  // =========================================================================
  // 15. DUPLICATE CASH COLLECTION
  // =========================================================================
  describe('Requirement 15: Duplicate cash collection', () => {
    it('rejects duplicate cash collection when order total is already fully collected', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'ord-cash-1',
        restaurantId: 'rest-1',
        totalAmountPaise: 40000,
        status: OrderStatus.FULFILLED,
        checkout: { paymentMethod: PaymentMethod.CASH },
      });
      prisma.user.findUnique.mockResolvedValue({
        id: 'staff-1',
        role: UserRole.RESTAURANT_STAFF,
      });
      prisma.restaurantUser.findUnique.mockResolvedValue({
        restaurantId: 'rest-1',
        userId: 'staff-1',
      });
      prisma.cashCollection.findMany.mockResolvedValue([
        { id: 'coll-1', amountCollectedPaise: 40000 },
      ]);

      await expect(
        service.recordCashCollection('ord-cash-1', 'staff-1'),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.recordCashCollection('ord-cash-1', 'staff-1'),
      ).rejects.toThrow(/already been fully collected/);
    });
  });

  // =========================================================================
  // 16. CASH AMOUNT VALIDATION
  // =========================================================================
  describe('Requirement 16: Cash amount validation', () => {
    it('rejects non-positive collection amounts', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'ord-cash-2',
        restaurantId: 'rest-1',
        totalAmountPaise: 50000,
        status: OrderStatus.FULFILLED,
        checkout: { paymentMethod: PaymentMethod.CASH },
      });
      prisma.user.findUnique.mockResolvedValue({
        id: 'staff-1',
        role: UserRole.RESTAURANT_STAFF,
      });
      prisma.restaurantUser.findUnique.mockResolvedValue({
        restaurantId: 'rest-1',
        userId: 'staff-1',
      });
      prisma.cashCollection.findMany.mockResolvedValue([]);

      await expect(
        service.recordCashCollection('ord-cash-2', 'staff-1', {
          amountCollectedPaise: 0,
        }),
      ).rejects.toThrow(/greater than zero/);
    });

    it('rejects collection amounts that exceed outstanding balance', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'ord-cash-3',
        restaurantId: 'rest-1',
        totalAmountPaise: 50000,
        status: OrderStatus.FULFILLED,
        checkout: { paymentMethod: PaymentMethod.CASH },
      });
      prisma.user.findUnique.mockResolvedValue({
        id: 'staff-1',
        role: UserRole.RESTAURANT_STAFF,
      });
      prisma.restaurantUser.findUnique.mockResolvedValue({
        restaurantId: 'rest-1',
        userId: 'staff-1',
      });
      prisma.cashCollection.findMany.mockResolvedValue([
        { id: 'coll-1', amountCollectedPaise: 30000 },
      ]); // Remaining: 20000

      await expect(
        service.recordCashCollection('ord-cash-3', 'staff-1', {
          amountCollectedPaise: 25000,
        }),
      ).rejects.toThrow(/exceeds outstanding balance/);
    });

    it('successfully collects partial and full cash amounts and updates Payment to COLLECTED_BY_RESTAURANT', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'ord-cash-4',
        restaurantId: 'rest-1',
        checkoutId: 'chk-cash',
        totalAmountPaise: 50000,
        status: OrderStatus.FULFILLED,
        checkout: {
          paymentMethod: PaymentMethod.CASH,
          payment: { id: 'pmt-cash', status: PaymentStatus.PENDING_CASH_COLLECTION },
        },
      });
      prisma.user.findUnique.mockResolvedValue({
        id: 'staff-1',
        role: UserRole.RESTAURANT_STAFF,
      });
      prisma.restaurantUser.findUnique.mockResolvedValue({
        restaurantId: 'rest-1',
        userId: 'staff-1',
      });
      prisma.cashCollection.findMany.mockResolvedValue([]);
      prisma.cashCollection.create.mockResolvedValue({
        id: 'coll-new',
        orderId: 'ord-cash-4',
        amountCollectedPaise: 50000,
      });
      prisma.order.findMany.mockResolvedValue([
        {
          id: 'ord-cash-4',
          totalAmountPaise: 50000,
          status: OrderStatus.FULFILLED,
          cashCollections: [{ amountCollectedPaise: 50000 }],
        },
      ]);

      const result = await service.recordCashCollection('ord-cash-4', 'staff-1');

      expect(result.isFullyCollected).toBe(true);
      expect(result.outstandingPaise).toBe(0);
      expect(prisma.payment.update).toHaveBeenCalledWith({
        where: { id: 'pmt-cash' },
        data: { status: PaymentStatus.COLLECTED_BY_RESTAURANT },
      });
    });
  });

  // =========================================================================
  // 17. ONLINE PAYMENT ISOLATION
  // =========================================================================
  describe('Requirement 17: Online payment isolation', () => {
    it('blocks cash collection on an order placed with ONLINE_RAZORPAY payment', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'ord-online-1',
        restaurantId: 'rest-1',
        totalAmountPaise: 75000,
        status: OrderStatus.ACCEPTED,
        checkout: { paymentMethod: PaymentMethod.ONLINE_RAZORPAY },
      });
      prisma.user.findUnique.mockResolvedValue({
        id: 'staff-1',
        role: UserRole.RESTAURANT_STAFF,
      });
      prisma.restaurantUser.findUnique.mockResolvedValue({
        restaurantId: 'rest-1',
        userId: 'staff-1',
      });

      await expect(
        service.recordCashCollection('ord-online-1', 'staff-1'),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.recordCashCollection('ord-online-1', 'staff-1'),
      ).rejects.toThrow(/only eligible for CASH orders/);
    });
  });

  // =========================================================================
  // 18. KDS TABLE NUMBER RETRIEVAL
  // =========================================================================
  describe('Requirement 18: KDS table number retrieval', () => {
    it('queries and returns persisted table relation with tableNumber and sectionName', async () => {
      const mockKdsOrders = [
        {
          id: 'ord-table-1',
          restaurantId: 'rest-1',
          fulfilmentType: FulfilmentType.DINE_IN,
          status: OrderStatus.ACCEPTED,
          table: {
            id: 'tbl-12',
            tableNumber: '12',
            sectionName: 'Rooftop Balcony',
          },
        },
      ];
      prisma.order.findMany.mockResolvedValue(mockKdsOrders);

      const orders = await service.getRestaurantOrders('rest-1');

      expect(orders).toHaveLength(1);
      expect(orders[0].table?.tableNumber).toBe('12');
      expect(orders[0].table?.sectionName).toBe('Rooftop Balcony');
      expect(prisma.order.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          include: expect.objectContaining({
            table: {
              select: { id: true, tableNumber: true, sectionName: true },
            },
          }),
        }),
      );
    });
  });
});

