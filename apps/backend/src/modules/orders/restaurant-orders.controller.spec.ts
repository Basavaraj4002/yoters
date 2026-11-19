import { Test, TestingModule } from '@nestjs/testing';
import { RestaurantOrdersController } from './restaurant-orders.controller';
import { OrdersService } from './orders.service';
import { OrderStatus } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';

describe('RestaurantOrdersController', () => {
  let controller: RestaurantOrdersController;
  let ordersService: any;

  beforeEach(async () => {
    ordersService = {
      getRestaurantOrders: jest.fn().mockResolvedValue([
        { id: 'ord-101', restaurantId: 'rest-1', status: OrderStatus.PLACED },
      ]),
      acceptOrder: jest.fn().mockResolvedValue({
        id: 'ord-101',
        status: OrderStatus.ACCEPTED,
      }),
      rejectOrder: jest.fn().mockResolvedValue({
        id: 'ord-101',
        status: OrderStatus.REJECTED,
      }),
      updateRestaurantOrderStatus: jest.fn().mockResolvedValue({
        id: 'ord-101',
        status: OrderStatus.PREPARING,
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [RestaurantOrdersController],
      providers: [
        { provide: OrdersService, useValue: ordersService },
        { provide: PrismaService, useValue: {} },
      ],
    }).compile();

    controller = module.get<RestaurantOrdersController>(RestaurantOrdersController);
  });

  it('delegates getRestaurantOrders to OrdersService', async () => {
    const result = await controller.getRestaurantOrders('rest-1', OrderStatus.PLACED);
    expect(result).toHaveLength(1);
    expect(ordersService.getRestaurantOrders).toHaveBeenCalledWith('rest-1', OrderStatus.PLACED, undefined);
  });

  it('delegates acceptOrder with estimated minutes', async () => {
    const result = await controller.acceptOrder(
      'rest-1',
      'ord-101',
      'staff-1',
      { estimatedReadyMinutes: 20 },
      { ip: '127.0.0.1' } as any,
    );
    expect(result.status).toBe(OrderStatus.ACCEPTED);
    expect(ordersService.acceptOrder).toHaveBeenCalledWith(
      'rest-1',
      'ord-101',
      'staff-1',
      { estimatedReadyMinutes: 20 },
      '127.0.0.1',
    );
  });

  it('delegates rejectOrder with reason', async () => {
    const result = await controller.rejectOrder(
      'rest-1',
      'ord-101',
      'staff-1',
      { reason: 'Kitchen full' },
      { ip: '127.0.0.1' } as any,
    );
    expect(result.status).toBe(OrderStatus.REJECTED);
    expect(ordersService.rejectOrder).toHaveBeenCalledWith(
      'rest-1',
      'ord-101',
      'staff-1',
      { reason: 'Kitchen full' },
      '127.0.0.1',
    );
  });

  it('delegates updateStatus to advance kitchen lifecycle', async () => {
    const result = await controller.updateStatus(
      'rest-1',
      'ord-101',
      'staff-1',
      { status: OrderStatus.PREPARING },
      { ip: '127.0.0.1' } as any,
    );
    expect(result.status).toBe(OrderStatus.PREPARING);
    expect(ordersService.updateRestaurantOrderStatus).toHaveBeenCalledWith(
      'rest-1',
      'ord-101',
      'staff-1',
      OrderStatus.PREPARING,
      '127.0.0.1',
    );
  });

  it('delegates updateStatus with rider details for OUT_FOR_DELIVERY', async () => {
    await controller.updateStatus(
      'rest-1',
      'ord-101',
      'staff-1',
      { status: OrderStatus.OUT_FOR_DELIVERY, riderName: 'Ramesh', riderPhone: '+919876543210' },
      { ip: '127.0.0.1' } as any,
    );
    expect(ordersService.updateRestaurantOrderStatus).toHaveBeenCalledWith(
      'rest-1',
      'ord-101',
      'staff-1',
      OrderStatus.OUT_FOR_DELIVERY,
      '127.0.0.1',
      { riderName: 'Ramesh', riderPhone: '+919876543210' },
    );
  });
});

