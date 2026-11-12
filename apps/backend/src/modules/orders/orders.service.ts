import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { OrderStatus } from '@prisma/client';

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async getMyOrders(userId: string) {
    return this.prisma.order.findMany({
      where: { userId },
      include: {
        restaurant: {
          select: { id: true, name: true, slug: true, phone: true },
        },
        items: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getOrderById(orderId: string, userId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        restaurant: {
          select: { id: true, name: true, slug: true, phone: true, addressLine1: true },
        },
        items: true,
        statusEvents: {
          orderBy: { createdAt: 'asc' },
        },
        deliveryDetail: {
          include: { address: true },
        },
      },
    });

    if (!order || order.userId !== userId) {
      throw new NotFoundException('Order not found');
    }

    return order;
  }

  async cancelOrder(orderId: string, userId: string, ipAddress?: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { restaurant: true },
    });

    if (!order || order.userId !== userId) {
      throw new NotFoundException('Order not found');
    }

    // Cancellation rule: Allowed if and only if status is PLACED (unaccepted)
    if (order.status !== OrderStatus.PLACED) {
      throw new BadRequestException(
        `Cannot cancel order. The kitchen has already transitioned this order to ${order.status}. Cancellations are only permitted before restaurant acceptance.`,
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const cancelledOrder = await tx.order.update({
        where: { id: orderId },
        data: {
          status: OrderStatus.CANCELLED_BY_CUSTOMER,
        },
      });

      await tx.orderStatusEvent.create({
        data: {
          orderId,
          previousStatus: OrderStatus.PLACED,
          newStatus: OrderStatus.CANCELLED_BY_CUSTOMER,
          actorId: userId,
          notes: 'Order cancelled by customer before restaurant acceptance',
        },
      });

      return cancelledOrder;
    });

    await this.auditService.logAction({
      actorId: userId,
      action: 'ORDER_CANCELLED_BY_CUSTOMER',
      resourceType: 'order',
      resourceId: orderId,
      payload: { restaurantId: order.restaurantId, amount: order.totalAmountPaise },
      ipAddress,
    });

    return {
      message: 'Order cancelled successfully',
      order: updated,
    };
  }
}

