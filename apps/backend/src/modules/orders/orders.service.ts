import {
  Injectable,
  Optional,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { PaymentsService } from '../payments/payments.service';
import { LedgerService } from '../ledger/ledger.service';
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
  AcceptOrderDto,
  RejectOrderDto,
  UpdateOrderStatusDto,
  RecordCashCollectionDto,
} from './dto/restaurant-order.dto';

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly paymentsService: PaymentsService,
    private readonly notificationsService: NotificationsService,
    @Optional()
    private readonly ledgerService?: LedgerService,
  ) {}

  // =========================================================================
  // CUSTOMER ORDER RETRIEVAL & TRACKING
  // =========================================================================

  async getMyOrders(userId: string) {
    return this.prisma.order.findMany({
      where: { userId },
      include: {
        checkout: {
          select: {
            id: true,
            checkoutCode: true,
            status: true,
            paymentMethod: true,
            payment: {
              select: {
                id: true,
                status: true,
                amountPaise: true,
              },
            },
          },
        },
        restaurant: {
          select: { id: true, name: true, slug: true, phone: true },
        },
        table: {
          select: { id: true, tableNumber: true, sectionName: true },
        },
        items: true,
        deliveryDetail: {
          include: { address: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getOrderById(orderId: string, userId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        checkout: {
          select: {
            id: true,
            checkoutCode: true,
            status: true,
            paymentMethod: true,
            payment: {
              select: {
                id: true,
                status: true,
                amountPaise: true,
                paymentMethod: true,
              },
            },
            orders: {
              select: {
                id: true,
                orderNumber: true,
                status: true,
                fulfilmentType: true,
                totalAmountPaise: true,
                restaurant: { select: { id: true, name: true, slug: true } },
              },
            },
          },
        },
        restaurant: {
          select: { id: true, name: true, slug: true, phone: true, addressLine1: true },
        },
        table: {
          select: { id: true, tableNumber: true, sectionName: true },
        },
        items: true,
        statusEvents: {
          orderBy: { createdAt: 'asc' },
        },
        deliveryDetail: {
          include: { address: true },
        },
        cashCollections: {
          select: {
            id: true,
            amountCollectedPaise: true,
            collectedAt: true,
            notes: true,
          },
        },
      },
    });

    if (!order || order.userId !== userId) {
      throw new NotFoundException('Order not found');
    }

    return order;
  }

  async getPublicOrderTracking(orderNumber: string) {
    const order = await this.prisma.order.findUnique({
      where: { orderNumber },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        fulfilmentType: true,
        subtotalPaise: true,
        taxPaise: true,
        deliveryFeePaise: true,
        platformFeePaise: true,
        discountPaise: true,
        totalAmountPaise: true,
        pickupCode: true,
        estimatedReadyAt: true,
        createdAt: true,
        restaurant: {
          select: { id: true, name: true, phone: true, addressLine1: true },
        },
        table: {
          select: { id: true, tableNumber: true, sectionName: true },
        },
        items: {
          select: { id: true, itemName: true, quantity: true, unitPricePaise: true, totalPricePaise: true },
        },
        statusEvents: {
          select: { id: true, previousStatus: true, newStatus: true, createdAt: true, notes: true },
          orderBy: { createdAt: 'asc' },
        },
        deliveryDetail: {
          select: { riderName: true, riderPhone: true, dispatchedAt: true, deliveredAt: true },
        },
      },
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    return order;
  }

  // =========================================================================
  // CUSTOMER CANCELLATION ENGINE
  // =========================================================================

  async cancelOrder(orderId: string, userId: string, ipAddress?: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { restaurant: true },
    });

    if (!order || order.userId !== userId) {
      throw new NotFoundException('Order not found');
    }

    // Pre-check outside transaction
    if (order.status !== OrderStatus.PLACED) {
      throw new BadRequestException(
        `Cannot cancel order. The kitchen has already transitioned this order to ${order.status}. Cancellations are only permitted before restaurant acceptance.`,
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      // Row lock to prevent concurrent acceptance / status progression
      if (typeof (tx as any).$queryRaw === 'function') {
        try {
          await (tx as any).$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;
        } catch {
          // Graceful fallback if mock or unsupported
        }
      }

      // Re-read inside transaction to verify status under row lock
      const current = await tx.order.findUnique({ where: { id: orderId } });
      if (!current) throw new NotFoundException('Order not found');

      if (current.status !== OrderStatus.PLACED) {
        throw new BadRequestException(
          `Cannot cancel order. The kitchen has already transitioned this order to ${current.status}. Cancellations are only permitted before restaurant acceptance.`,
        );
      }

      const cancelledOrder = await tx.order.update({
        where: { id: orderId },
        data: {
          status: OrderStatus.CANCELLED_BY_CUSTOMER,
        },
      });

      await tx.orderStatusEvent.create({
        data: {
          orderId,
          previousStatus: current.status,
          newStatus: OrderStatus.CANCELLED_BY_CUSTOMER,
          actorId: userId,
          notes: 'Order cancelled by customer before restaurant acceptance',
        },
      });

      // Synchronize parent checkout aggregated state
      await this.synchronizeParentCheckoutStatus(tx, order.checkoutId);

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

    // Post-commit notification to customer and restaurant kitchen (fault-isolated)
    this.notificationsService
      .notifyOrderCancelledByCustomer({
        orderId: updated.id,
        orderNumber: updated.orderNumber,
        restaurantId: order.restaurantId,
        restaurantName: order.restaurant?.name || 'Restaurant',
      })
      .catch((err: any) => {
        this.logger.warn(`Failed to dispatch cancel notification: ${err.message}`);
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
        table: {
          select: { id: true, tableNumber: true, sectionName: true },
        },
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
      include: { restaurant: { select: { id: true, name: true } } },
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
      // Row lock to serialize transitions and protect against race with customer cancel
      if (typeof (tx as any).$queryRaw === 'function') {
        try {
          await (tx as any).$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;
        } catch {
          // Graceful fallback
        }
      }

      // Re-read under lock
      const current = await tx.order.findUnique({ where: { id: orderId } });
      if (!current || current.restaurantId !== restaurantId) {
        throw new NotFoundException('Order not found for this restaurant');
      }

      if (current.status !== OrderStatus.PLACED) {
        throw new BadRequestException(
          `Cannot accept order in status ${current.status}. Only PLACED orders can be accepted.`,
        );
      }

      const accepted = await tx.order.update({
        where: { id: orderId },
        data: {
          status: OrderStatus.ACCEPTED,
          ...(estimatedReadyAt ? { estimatedReadyAt } : {}),
        },
        include: {
          items: true,
          table: { select: { id: true, tableNumber: true, sectionName: true } },
          user: { select: { id: true, phone: true, profile: { select: { firstName: true, lastName: true } } } },
        },
      });

      await tx.orderStatusEvent.create({
        data: {
          orderId,
          previousStatus: current.status,
          newStatus: OrderStatus.ACCEPTED,
          actorId,
          notes: 'Accepted by kitchen',
        },
      });

      // Synchronize parent checkout aggregated state
      await this.synchronizeParentCheckoutStatus(tx, order.checkoutId);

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

    // Post-commit notification to customer (fault-isolated)
    this.notificationsService
      .notifyOrderAccepted({
        orderId: updated.id,
        orderNumber: updated.orderNumber,
        restaurantId,
        restaurantName: order.restaurant?.name || 'Restaurant',
        estimatedReadyMinutes: dto?.estimatedReadyMinutes,
      })
      .catch((err: any) => {
        this.logger.warn(`Failed to dispatch accept notification: ${err.message}`);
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
      include: { restaurant: { select: { id: true, name: true } } },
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
      // Row lock to serialize transitions
      if (typeof (tx as any).$queryRaw === 'function') {
        try {
          await (tx as any).$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;
        } catch {
          // Graceful fallback
        }
      }

      // Re-read under lock
      const current = await tx.order.findUnique({ where: { id: orderId } });
      if (!current || current.restaurantId !== restaurantId) {
        throw new NotFoundException('Order not found for this restaurant');
      }

      if (current.status !== OrderStatus.PLACED) {
        throw new BadRequestException(
          `Cannot reject order in status ${current.status}. Only PLACED orders can be rejected.`,
        );
      }

      const rejected = await tx.order.update({
        where: { id: orderId },
        data: {
          status: OrderStatus.REJECTED,
          rejectionReason: dto.reason,
        },
        include: {
          items: true,
          table: { select: { id: true, tableNumber: true, sectionName: true } },
          user: { select: { id: true, phone: true, profile: { select: { firstName: true, lastName: true } } } },
        },
      });

      await tx.orderStatusEvent.create({
        data: {
          orderId,
          previousStatus: current.status,
          newStatus: OrderStatus.REJECTED,
          actorId,
          notes: dto.reason,
        },
      });

      // Synchronize parent checkout aggregated state
      await this.synchronizeParentCheckoutStatus(tx, order.checkoutId);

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

    // Automatically trigger refund if online payment was captured (for this specific child order)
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

    // Post-commit notification to customer (fault-isolated)
    this.notificationsService
      .notifyOrderRejected({
        orderId: updated.id,
        orderNumber: updated.orderNumber,
        restaurantId,
        restaurantName: order.restaurant?.name || 'Restaurant',
        reason: dto.reason,
        refundInitiated: true,
      })
      .catch((err: any) => {
        this.logger.warn(`Failed to dispatch reject notification: ${err.message}`);
      });

    return updated;
  }

  async updateRestaurantOrderStatus(
    restaurantId: string,
    orderId: string,
    actorId: string,
    newStatus: OrderStatus,
    ipAddress?: string,
    riderDetails?: { riderName?: string; riderPhone?: string },
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { restaurant: { select: { id: true, name: true } } },
    });

    if (!order || order.restaurantId !== restaurantId) {
      throw new NotFoundException('Order not found for this restaurant');
    }

    // Permissible kitchen state transitions
    const validTransitions: Record<OrderStatus, OrderStatus[]> = {
      [OrderStatus.PLACED]: [OrderStatus.ACCEPTED, OrderStatus.REJECTED],
      [OrderStatus.ACCEPTED]: [OrderStatus.PREPARING, OrderStatus.READY_FOR_PICKUP],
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
      // Row lock to serialize transitions
      if (typeof (tx as any).$queryRaw === 'function') {
        try {
          await (tx as any).$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;
        } catch {
          // Graceful fallback
        }
      }

      // Re-read inside transaction under lock
      const current = await tx.order.findUnique({ where: { id: orderId } });
      if (!current || current.restaurantId !== restaurantId) {
        throw new NotFoundException('Order not found for this restaurant');
      }

      const dynamicAllowed = validTransitions[current.status] || [];
      if (!dynamicAllowed.includes(newStatus)) {
        throw new BadRequestException(
          `Invalid status transition from ${current.status} to ${newStatus}. Allowed next states: ${dynamicAllowed.join(', ') || 'None (terminal)'}`,
        );
      }

      // If dispatching for delivery, update rider info & dispatched timestamp
      if (newStatus === OrderStatus.OUT_FOR_DELIVERY) {
        await tx.deliveryDetail.updateMany({
          where: { orderId },
          data: {
            riderName: riderDetails?.riderName ?? undefined,
            riderPhone: riderDetails?.riderPhone ?? undefined,
            dispatchedAt: new Date(),
          },
        });
      } else if (newStatus === OrderStatus.FULFILLED && current.fulfilmentType === FulfilmentType.DELIVERY) {
        await tx.deliveryDetail.updateMany({
          where: { orderId },
          data: {
            deliveredAt: new Date(),
          },
        });
      }

      let generatedToken: string | undefined;
      if (newStatus === OrderStatus.READY_FOR_PICKUP && !current.pickupCode) {
        const startOfDay = new Date();
        startOfDay.setHours(0, 0, 0, 0);
        const readyTodayCount =
          typeof tx.order?.count === 'function'
            ? await tx.order.count({
                where: {
                  restaurantId,
                  pickupCode: { not: null },
                  updatedAt: { gte: startOfDay },
                },
              })
            : 0;
        generatedToken = `T-${String(readyTodayCount + 1).padStart(2, '0')}`;
      }

      const transitioned = await tx.order.update({
        where: { id: orderId },
        data: {
          status: newStatus,
          ...(generatedToken ? { pickupCode: generatedToken } : {}),
        },
        include: {
          items: true,
          table: { select: { id: true, tableNumber: true, sectionName: true } },
          user: { select: { id: true, phone: true, profile: { select: { firstName: true, lastName: true } } } },
          deliveryDetail: { include: { address: true } },
        },
      });

      await tx.orderStatusEvent.create({
        data: {
          orderId,
          previousStatus: current.status,
          newStatus,
          actorId,
          notes: `Status advanced to ${newStatus} by kitchen staff${riderDetails?.riderName ? ` (Rider: ${riderDetails.riderName})` : ''}`,
        },
      });

      // Synchronize parent checkout aggregated state
      await this.synchronizeParentCheckoutStatus(tx, order.checkoutId);

      return transitioned;
    });

    await this.auditService.logAction({
      actorId,
      action: 'ORDER_STATUS_UPDATED',
      resourceType: 'order',
      resourceId: orderId,
      payload: { restaurantId, previousStatus: order.status, newStatus, riderDetails },
      ipAddress,
    });

    // Post-commit status change notifications to customer (fault-isolated)
    const restaurantName = order.restaurant?.name || 'Restaurant';
    if (newStatus === OrderStatus.PREPARING) {
      this.notificationsService
        .notifyOrderPreparing({
          orderId: updated.id,
          orderNumber: updated.orderNumber,
          restaurantId,
          restaurantName,
        })
        .catch((err: any) =>
          this.logger.warn(`Failed to dispatch preparing notification: ${err.message}`),
        );
    } else if (newStatus === OrderStatus.READY_FOR_PICKUP) {
      this.notificationsService
        .notifyOrderReadyForPickup({
          orderId: updated.id,
          orderNumber: updated.orderNumber,
          restaurantId,
          restaurantName,
          fulfilmentType: order.fulfilmentType,
        })
        .catch((err: any) =>
          this.logger.warn(`Failed to dispatch ready notification: ${err.message}`),
        );
    } else if (newStatus === OrderStatus.OUT_FOR_DELIVERY) {
      this.notificationsService
        .notifyOrderOutForDelivery({
          orderId: updated.id,
          orderNumber: updated.orderNumber,
          restaurantId,
          restaurantName,
        })
        .catch((err: any) =>
          this.logger.warn(`Failed to dispatch delivery notification: ${err.message}`),
        );
    } else if (
      newStatus === OrderStatus.FULFILLED ||
      newStatus === OrderStatus.SERVED
    ) {
      this.notificationsService
        .notifyOrderFulfilled({
          orderId: updated.id,
          orderNumber: updated.orderNumber,
          restaurantId,
          restaurantName,
        })
        .catch((err: any) =>
          this.logger.warn(`Failed to dispatch fulfilled notification: ${err.message}`),
        );
    }

    return updated;
  }

  // =========================================================================
  // CASH COLLECTION ENGINE (Phase 5.3 Step 6)
  // =========================================================================

  async recordCashCollection(
    orderId: string,
    actorId: string,
    dto?: RecordCashCollectionDto,
    ipAddress?: string,
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        checkout: {
          include: { payment: true },
        },
        restaurant: true,
      },
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    // 1. Authorization: Actor must be admin or member of this restaurant
    const caller = await this.prisma.user.findUnique({
      where: { id: actorId },
      select: { id: true, role: true },
    });

    const isPlatformAdmin =
      caller?.role === UserRole.ADMIN || caller?.role === UserRole.SUPER_ADMIN;

    if (!isPlatformAdmin) {
      const membership = await this.prisma.restaurantUser.findUnique({
        where: {
          restaurantId_userId: {
            restaurantId: order.restaurantId,
            userId: actorId,
          },
        },
      });

      if (!membership) {
        throw new ForbiddenException(
          'Tenant access denied: You do not have permissions for this restaurant',
        );
      }
    }

    // 2. Validate cash collection eligibility: Payment method must be CASH
    if (order.checkout.paymentMethod !== PaymentMethod.CASH) {
      throw new BadRequestException(
        `Cash collection is only eligible for CASH orders. This order was placed with ${order.checkout.paymentMethod}.`,
      );
    }

    // 3. Status eligibility: Order must not be cancelled or rejected
    if (
      order.status === OrderStatus.CANCELLED_BY_CUSTOMER ||
      order.status === OrderStatus.REJECTED
    ) {
      throw new BadRequestException(
        `Cannot collect cash for order in terminal status ${order.status}.`,
      );
    }

    // 4. Transaction with row lock and duplicate/overpayment protection
    const result = await this.prisma.$transaction(async (tx) => {
      if (typeof (tx as any).$queryRaw === 'function') {
        try {
          await (tx as any).$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;
        } catch {
          // Graceful fallback
        }
      }

      const existingCollections = await tx.cashCollection.findMany({
        where: { orderId },
      });

      const collectedSoFarPaise = existingCollections.reduce(
        (sum: number, c: any) => sum + c.amountCollectedPaise,
        0,
      );

      const outstandingPaise = order.totalAmountPaise - collectedSoFarPaise;

      if (outstandingPaise <= 0) {
        throw new BadRequestException('Order cash has already been fully collected');
      }

      const amountToCollect = dto?.amountCollectedPaise ?? outstandingPaise;

      if (amountToCollect <= 0) {
        throw new BadRequestException('Amount collected must be greater than zero paise');
      }

      if (amountToCollect > outstandingPaise) {
        throw new BadRequestException(
          `Amount to collect (${amountToCollect} paise) exceeds outstanding balance (${outstandingPaise} paise)`,
        );
      }

      const cashRecord = await tx.cashCollection.create({
        data: {
          orderId,
          collectedBy: actorId,
          amountCollectedPaise: amountToCollect,
          notes: dto?.notes || 'Cash collected by restaurant staff',
        },
      });

      // Check if all active child orders for this parent checkout are now fully collected
      const siblingOrders = await tx.order.findMany({
        where: { checkoutId: order.checkoutId },
        include: { cashCollections: true },
      });

      const allActiveFullyCollected = siblingOrders.every((sOrder: any) => {
        if (
          sOrder.status === OrderStatus.CANCELLED_BY_CUSTOMER ||
          sOrder.status === OrderStatus.REJECTED
        ) {
          return true; // Ignore cancelled/rejected
        }
        const sCollected = sOrder.cashCollections.reduce(
          (sum: number, c: any) => sum + c.amountCollectedPaise,
          0,
        );
        const currentAddition = sOrder.id === orderId ? amountToCollect : 0;
        return sCollected + currentAddition >= sOrder.totalAmountPaise;
      });

      if (allActiveFullyCollected && order.checkout.payment) {
        await tx.payment.update({
          where: { id: order.checkout.payment.id },
          data: { status: PaymentStatus.COLLECTED_BY_RESTAURANT },
        });
      }

      return {
        cashCollection: cashRecord,
        collectedSoFarPaise: collectedSoFarPaise + amountToCollect,
        outstandingPaise: outstandingPaise - amountToCollect,
        isFullyCollected: outstandingPaise - amountToCollect === 0,
      };
    });

    await this.auditService.logAction({
      actorId,
      action: 'ORDER_CASH_COLLECTED',
      resourceType: 'order',
      resourceId: orderId,
      payload: {
        restaurantId: order.restaurantId,
        amountCollectedPaise: result.cashCollection.amountCollectedPaise,
        outstandingPaise: result.outstandingPaise,
        isFullyCollected: result.isFullyCollected,
      },
      ipAddress,
    });

    if (this.ledgerService) {
      await this.ledgerService
        .recordCashCollectionEntry({
          collectionId: result.cashCollection.id,
          orderId,
          restaurantId: order.restaurantId,
          amountPaise: result.cashCollection.amountCollectedPaise,
          collectedBy: actorId,
        })
        .catch((err) => {
          this.logger.warn(`Ledger entry for cash collection skipped or failed: ${err.message}`);
        });
    }

    return {
      message: 'Cash collected successfully',
      ...result,
    };
  }

  // =========================================================================
  // PARENT CHECKOUT STATUS SYNCHRONIZATION (Phase 5.3 Step 3)
  // =========================================================================

  async synchronizeParentCheckoutStatus(
    tx: any,
    checkoutId: string,
  ): Promise<CheckoutStatus | null> {
    if (!checkoutId) return null;

    const checkout = await tx.checkout.findUnique({
      where: { id: checkoutId },
      include: { payment: true },
    });

    if (!checkout) return null;

    // Do not alter checkout if online payment has not yet been verified
    if (checkout.status === CheckoutStatus.PAYMENT_PENDING) {
      return CheckoutStatus.PAYMENT_PENDING;
    }

    const siblingOrders = await tx.order.findMany({
      where: { checkoutId },
      select: { id: true, status: true },
    });

    if (!siblingOrders || siblingOrders.length === 0) return checkout.status;

    const totalCount = siblingOrders.length;
    const fulfilledCount = siblingOrders.filter((o: any) => o.status === OrderStatus.FULFILLED).length;
    const cancelledCount = siblingOrders.filter(
      (o: any) => o.status === OrderStatus.CANCELLED_BY_CUSTOMER,
    ).length;
    const rejectedCount = siblingOrders.filter((o: any) => o.status === OrderStatus.REJECTED).length;
    const placedCount = siblingOrders.filter((o: any) => o.status === OrderStatus.PLACED).length;
    const activeProgressCount = siblingOrders.filter((o: any) =>
      [
        OrderStatus.ACCEPTED,
        OrderStatus.PREPARING,
        OrderStatus.READY_FOR_PICKUP,
        OrderStatus.SERVED,
        OrderStatus.OUT_FOR_DELIVERY,
      ].includes(o.status),
    ).length;

    const terminalCount = fulfilledCount + cancelledCount + rejectedCount;

    let targetStatus: CheckoutStatus;

    if (terminalCount === totalCount) {
      // All child orders are terminal
      if (fulfilledCount === totalCount) {
        targetStatus = CheckoutStatus.COMPLETED;
      } else if (cancelledCount === totalCount) {
        targetStatus = CheckoutStatus.CANCELLED;
      } else if (rejectedCount === totalCount) {
        targetStatus = CheckoutStatus.REJECTED;
      } else if (fulfilledCount > 0) {
        targetStatus = CheckoutStatus.PARTIALLY_COMPLETED;
      } else {
        targetStatus = CheckoutStatus.CANCELLED;
      }
    } else {
      // In-flight (some child orders still non-terminal)
      if (fulfilledCount > 0) {
        targetStatus = CheckoutStatus.PARTIALLY_COMPLETED;
      } else if (
        rejectedCount > 0 ||
        cancelledCount > 0 ||
        (activeProgressCount > 0 && placedCount > 0)
      ) {
        targetStatus = CheckoutStatus.PARTIALLY_ACCEPTED;
      } else {
        targetStatus = CheckoutStatus.CONFIRMED;
      }
    }

    if (checkout.status !== targetStatus) {
      await tx.checkout.update({
        where: { id: checkoutId },
        data: { status: targetStatus },
      });
    }

    return targetStatus;
  }
}
