import { Test, TestingModule } from '@nestjs/testing';
import { OrdersService } from './orders.service';
import { PrismaService } from '../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { PaymentsService } from '../payments/payments.service';
import { NotificationsService } from '../notifications/notifications.service';
import { OrderStatus } from '@prisma/client';
import { NotFoundException, BadRequestException } from '@nestjs/common';

describe('OrdersService', () => {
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
      orderStatusEvent: {
        create: jest.fn(),
      },
      $transaction: jest.fn((cb) => cb(prisma)),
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

  describe('getMyOrders', () => {
    it('returns orders list for the user', async () => {
      const mockOrders = [
        { id: 'ord-1', userId: 'user-1', status: OrderStatus.PLACED },
      ];
      prisma.order.findMany.mockResolvedValue(mockOrders);

      const result = await service.getMyOrders('user-1');
      expect(result).toEqual(mockOrders);
      expect(prisma.order.findMany).toHaveBeenCalledWith({
        where: { userId: 'user-1' },
        include: expect.any(Object),
        orderBy: { createdAt: 'desc' },
      });
    });
  });

  describe('cancelOrder', () => {
    it('allows cancellation if order is in PLACED status', async () => {
      const mockOrder = {
        id: 'ord-1',
        userId: 'user-1',
        status: OrderStatus.PLACED,
        restaurantId: 'rest-1',
        totalAmountPaise: 50000,
      };
      prisma.order.findUnique.mockResolvedValue(mockOrder);
      prisma.order.update.mockResolvedValue({
        ...mockOrder,
        status: OrderStatus.CANCELLED_BY_CUSTOMER,
      });

      const result = await service.cancelOrder('ord-1', 'user-1');

      expect(result.message).toEqual('Order cancelled successfully');
      expect(result.order.status).toEqual(OrderStatus.CANCELLED_BY_CUSTOMER);
      expect(audit.logAction).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'ORDER_CANCELLED_BY_CUSTOMER',
          resourceId: 'ord-1',
        }),
      );
    });

    it('rejects cancellation if order has already been ACCEPTED by restaurant', async () => {
      const mockOrder = {
        id: 'ord-1',
        userId: 'user-1',
        status: OrderStatus.ACCEPTED,
        restaurantId: 'rest-1',
      };
      prisma.order.findUnique.mockResolvedValue(mockOrder);

      await expect(service.cancelOrder('ord-1', 'user-1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('throws NotFoundException if order does not belong to user', async () => {
      const mockOrder = {
        id: 'ord-1',
        userId: 'other-user',
        status: OrderStatus.PLACED,
      };
      prisma.order.findUnique.mockResolvedValue(mockOrder);

      await expect(service.cancelOrder('ord-1', 'user-1')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('getRestaurantOrders', () => {
    it('queries orders for specific restaurant and status', async () => {
      const mockOrders = [{ id: 'ord-101', restaurantId: 'rest-1', status: OrderStatus.PLACED }];
      prisma.order.findMany.mockResolvedValue(mockOrders);

      const result = await service.getRestaurantOrders('rest-1', OrderStatus.PLACED);

      expect(result).toEqual(mockOrders);
      expect(prisma.order.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { restaurantId: 'rest-1', status: OrderStatus.PLACED },
        }),
      );
    });
  });

  describe('acceptOrder', () => {
    it('successfully accepts PLACED order and logs audit event', async () => {
      const mockOrder = {
        id: 'ord-101',
        restaurantId: 'rest-1',
        status: OrderStatus.PLACED,
      };
      prisma.order.findUnique.mockResolvedValue(mockOrder);
      prisma.order.update.mockResolvedValue({
        ...mockOrder,
        status: OrderStatus.ACCEPTED,
      });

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

    it('rejects acceptance if order is not PLACED', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'ord-101',
        restaurantId: 'rest-1',
        status: OrderStatus.ACCEPTED,
      });

      await expect(
        service.acceptOrder('rest-1', 'ord-101', 'staff-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws NotFoundException if order belongs to another restaurant', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'ord-101',
        restaurantId: 'different-rest',
        status: OrderStatus.PLACED,
      });

      await expect(
        service.acceptOrder('rest-1', 'ord-101', 'staff-1'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('rejectOrder', () => {
    it('successfully rejects PLACED order with reason', async () => {
      const mockOrder = {
        id: 'ord-101',
        restaurantId: 'rest-1',
        status: OrderStatus.PLACED,
      };
      prisma.order.findUnique.mockResolvedValue(mockOrder);
      prisma.order.update.mockResolvedValue({
        ...mockOrder,
        status: OrderStatus.REJECTED,
        rejectionReason: 'Kitchen out of stock',
      });

      const result = await service.rejectOrder('rest-1', 'ord-101', 'staff-1', {
        reason: 'Kitchen out of stock',
      });

      expect(result.status).toBe(OrderStatus.REJECTED);
      expect(audit.logAction).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'ORDER_REJECTED_BY_RESTAURANT',
          resourceId: 'ord-101',
        }),
      );
    });
  });

  describe('updateRestaurantOrderStatus', () => {
    it('advances status from ACCEPTED to PREPARING', async () => {
      const mockOrder = {
        id: 'ord-101',
        restaurantId: 'rest-1',
        status: OrderStatus.ACCEPTED,
      };
      prisma.order.findUnique.mockResolvedValue(mockOrder);
      prisma.order.update.mockResolvedValue({
        ...mockOrder,
        status: OrderStatus.PREPARING,
      });

      const result = await service.updateRestaurantOrderStatus(
        'rest-1',
        'ord-101',
        'staff-1',
        OrderStatus.PREPARING,
      );

      expect(result.status).toBe(OrderStatus.PREPARING);
    });

    it('rejects invalid state transition', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'ord-101',
        restaurantId: 'rest-1',
        status: OrderStatus.PLACED,
      });

      await expect(
        service.updateRestaurantOrderStatus(
          'rest-1',
          'ord-101',
          'staff-1',
          OrderStatus.FULFILLED,
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });
});

