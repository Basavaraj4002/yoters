import { Test, TestingModule } from '@nestjs/testing';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { OrderStatus, PaymentMethod } from '@prisma/client';

describe('OrdersController', () => {
  let controller: OrdersController;
  let ordersService: any;

  beforeEach(async () => {
    ordersService = {
      getMyOrders: jest.fn().mockResolvedValue([
        { id: 'ord-1', orderNumber: 'ORD-1001', status: OrderStatus.PLACED },
      ]),
      getOrderById: jest.fn().mockResolvedValue({
        id: 'ord-1',
        orderNumber: 'ORD-1001',
        status: OrderStatus.PLACED,
        checkout: { checkoutCode: 'CHK-101', paymentMethod: PaymentMethod.CASH },
      }),
      cancelOrder: jest.fn().mockResolvedValue({
        message: 'Order cancelled successfully',
        order: { id: 'ord-1', status: OrderStatus.CANCELLED_BY_CUSTOMER },
      }),
      recordCashCollection: jest.fn().mockResolvedValue({
        message: 'Cash collected successfully',
        cashCollection: { id: 'cash-1', amountCollectedPaise: 50000 },
        outstandingPaise: 0,
        isFullyCollected: true,
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [OrdersController],
      providers: [{ provide: OrdersService, useValue: ordersService }],
    }).compile();

    controller = module.get<OrdersController>(OrdersController);
  });

  it('delegates getMyOrders to OrdersService', async () => {
    const result = await controller.getMyOrders('user-1');
    expect(result).toHaveLength(1);
    expect(ordersService.getMyOrders).toHaveBeenCalledWith('user-1');
  });

  it('delegates getOrderById with user ownership to OrdersService', async () => {
    const result = await controller.getOrderById('ord-1', 'user-1');
    expect(result.id).toBe('ord-1');
    expect(ordersService.getOrderById).toHaveBeenCalledWith('ord-1', 'user-1');
  });

  it('delegates cancelOrder to OrdersService', async () => {
    const result = await controller.cancelOrder('ord-1', 'user-1', { ip: '127.0.0.1' } as any);
    expect(result.message).toBe('Order cancelled successfully');
    expect(ordersService.cancelOrder).toHaveBeenCalledWith('ord-1', 'user-1', '127.0.0.1');
  });

  it('delegates recordCashCollection to OrdersService', async () => {
    const result = await controller.recordCashCollection(
      'ord-1',
      'staff-1',
      { amountCollectedPaise: 50000, notes: 'Counter billing' },
      { ip: '127.0.0.1' } as any,
    );
    expect(result.isFullyCollected).toBe(true);
    expect(ordersService.recordCashCollection).toHaveBeenCalledWith(
      'ord-1',
      'staff-1',
      { amountCollectedPaise: 50000, notes: 'Counter billing' },
      '127.0.0.1',
    );
  });
});

