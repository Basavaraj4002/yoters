import { Test, TestingModule } from '@nestjs/testing';
import { OrdersService } from './orders.service';
import { PrismaService } from '../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { OrderStatus } from '@prisma/client';
import { NotFoundException, BadRequestException } from '@nestjs/common';

describe('OrdersService', () => {
  let service: OrdersService;
  let prisma: any;
  let audit: any;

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

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: audit },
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
});

