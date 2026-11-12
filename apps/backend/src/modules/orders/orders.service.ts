import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { PaymentsService } from '../payments/payments.service';
import { OrderStatus, FulfilmentType } from '@prisma/client';
import { AcceptOrderDto, RejectOrderDto, UpdateOrderStatusDto } from './dto/restaurant-order.dto';

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly paymentsService: PaymentsService,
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

    // Automatically trigger refund if online payment was captured
    await this.paymentsService
      .initiateOrderRefund(
        orderId,
        order.totalAmountPaise,
        'Order cancelled by customer before restaurant acceptance',
        userId,
        ipAddress,
      )
      .catch((err) => {
        this.logger.warn(`Refund skipped or failed for cancelled order ${orderId}: ${err.message}`);
      });

    return {
      message: 'Order cancelled successfully',
      order: updated,
    };
  }

  // =========================================================================
  // RESTAURANT KDS / ORDER LIFECYCLE MANAGEMENT
  // =========================================================================

  async getRestaurantOrders(
    restaurantId: string,
    status?: OrderStatus,
    fulfilmentType?: FulfilmentType,
  ) {
    const where: any = { restaurantId };
    if (status) where.status = status;
    if (fulfilmentType) where.fulfilmentType = fulfilmentType;

    return this.prisma.order.findMany({
      where,
      include: {
        items: true,
        user: {
          select: {
            id: true,
            phone: true,
            email: true,
            profile: { select: { firstName: true, lastName: true } },
          },
        },
        deliveryDetail: {
          include: { address: true },
        },
        statusEvents: {
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async acceptOrder(
    restaurantId: string,
    orderId: string,
    actorId: string,
    dto?: AcceptOrderDto,
    ipAddress?: string,
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
    });

    if (!order || order.restaurantId !== restaurantId) {
      throw new NotFoundException('Order not found for this restaurant');
    }

    if (order.status !== OrderStatus.PLACED) {
      throw new BadRequestException(
        `Cannot accept order in status ${order.status}. Only PLACED orders can be accepted.`,
      );
    }

    const estimatedReadyAt = dto?.estimatedReadyMinutes
      ? new Date(Date.now() + dto.estimatedReadyMinutes * 60000)
      : undefined;

    const updated = await this.prisma.$transaction(async (tx) => {
      const accepted = await tx.order.update({
        where: { id: orderId },
        data: {
          status: OrderStatus.ACCEPTED,
          ...(estimatedReadyAt ? { estimatedReadyAt } : {}),
        },
        include: { items: true, user: { select: { id: true, phone: true, profile: { select: { firstName: true, lastName: true } } } } },
      });

      await tx.orderStatusEvent.create({
        data: {
          orderId,
          previousStatus: OrderStatus.PLACED,
          newStatus: OrderStatus.ACCEPTED,
          actorId,
          notes: 'Accepted by kitchen',
        },
      });

      return accepted;
    });

    await this.auditService.logAction({
      actorId,
      action: 'ORDER_ACCEPTED_BY_RESTAURANT',
      resourceType: 'order',
      resourceId: orderId,
      payload: { restaurantId, status: OrderStatus.ACCEPTED },
      ipAddress,
    });

    return updated;
  }

  async rejectOrder(
    restaurantId: string,
    orderId: string,
    actorId: string,
    dto: RejectOrderDto,
    ipAddress?: string,
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
    });

    if (!order || order.restaurantId !== restaurantId) {
      throw new NotFoundException('Order not found for this restaurant');
    }

    if (order.status !== OrderStatus.PLACED) {
      throw new BadRequestException(
        `Cannot reject order in status ${order.status}. Only PLACED orders can be rejected.`,
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const rejected = await tx.order.update({
        where: { id: orderId },
        data: {
          status: OrderStatus.REJECTED,
          rejectionReason: dto.reason,
        },
        include: { items: true, user: { select: { id: true, phone: true, profile: { select: { firstName: true, lastName: true } } } } },
      });

      await tx.orderStatusEvent.create({
        data: {
          orderId,
          previousStatus: OrderStatus.PLACED,
          newStatus: OrderStatus.REJECTED,
          actorId,
          notes: dto.reason,
        },
      });

      return rejected;
    });

    await this.auditService.logAction({
      actorId,
      action: 'ORDER_REJECTED_BY_RESTAURANT',
      resourceType: 'order',
      resourceId: orderId,
      payload: { restaurantId, reason: dto.reason },
      ipAddress,
    });

    // Automatically trigger refund if online payment was captured
    await this.paymentsService
      .initiateOrderRefund(
        orderId,
        order.totalAmountPaise,
        `Order rejected by restaurant: ${dto.reason}`,
        actorId,
        ipAddress,
      )
      .catch((err) => {
        this.logger.warn(`Refund skipped or failed for rejected order ${orderId}: ${err.message}`);
      });

    return updated;
  }

  async updateRestaurantOrderStatus(
    restaurantId: string,
    orderId: string,
    actorId: string,
    newStatus: OrderStatus,
    ipAddress?: string,
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
    });

    if (!order || order.restaurantId !== restaurantId) {
      throw new NotFoundException('Order not found for this restaurant');
    }

    // Validate permissible kitchen transitions
    const validTransitions: Record<OrderStatus, OrderStatus[]> = {
      [OrderStatus.PLACED]: [OrderStatus.ACCEPTED, OrderStatus.REJECTED],
      [OrderStatus.ACCEPTED]: [OrderStatus.PREPARING],
      [OrderStatus.PREPARING]: [OrderStatus.READY_FOR_PICKUP],
      [OrderStatus.READY_FOR_PICKUP]: [
        OrderStatus.SERVED,
        OrderStatus.OUT_FOR_DELIVERY,
        OrderStatus.FULFILLED,
      ],
      [OrderStatus.SERVED]: [OrderStatus.FULFILLED],
      [OrderStatus.OUT_FOR_DELIVERY]: [OrderStatus.FULFILLED],
      [OrderStatus.FULFILLED]: [],
      [OrderStatus.REJECTED]: [],
      [OrderStatus.CANCELLED_BY_CUSTOMER]: [],
      [OrderStatus.EXPIRED]: [],
    };

    const allowed = validTransitions[order.status] || [];
    if (!allowed.includes(newStatus)) {
      throw new BadRequestException(
        `Invalid status transition from ${order.status} to ${newStatus}. Allowed next states: ${allowed.join(', ') || 'None (terminal)'}`,
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const transitioned = await tx.order.update({
        where: { id: orderId },
        data: { status: newStatus },
        include: { items: true, user: { select: { id: true, phone: true, profile: { select: { firstName: true, lastName: true } } } } },
      });

      await tx.orderStatusEvent.create({
        data: {
          orderId,
          previousStatus: order.status,
          newStatus,
          actorId,
          notes: `Status advanced to ${newStatus} by kitchen staff`,
        },
      });

      return transitioned;
    });

    await this.auditService.logAction({
      actorId,
      action: 'ORDER_STATUS_UPDATED',
      resourceType: 'order',
      resourceId: orderId,
      payload: { restaurantId, previousStatus: order.status, newStatus },
      ipAddress,
    });

    return updated;
  }
}

