import { Injectable, Inject, Logger } from '@nestjs/common';
import {
  IPushNotificationProvider,
  PUSH_NOTIFICATION_PROVIDER_TOKEN,
  NotificationPayload,
} from './interfaces/push-notification-provider.interface';

export interface CheckoutCreatedNotificationParams {
  userId: string;
  checkoutCode: string;
  totalAmountPaise: number;
  customerDeviceToken?: string;
  childOrders: Array<{
    id: string;
    orderNumber: string;
    restaurantId: string;
    restaurantName: string;
    totalAmountPaise: number;
    itemsCount: number;
  }>;
}

export interface OrderAcceptedNotificationParams {
  orderId: string;
  orderNumber: string;
  restaurantId: string;
  restaurantName: string;
  estimatedReadyMinutes?: number;
  customerDeviceToken?: string;
}

export interface OrderRejectedNotificationParams {
  orderId: string;
  orderNumber: string;
  restaurantId: string;
  restaurantName: string;
  reason: string;
  refundInitiated?: boolean;
  customerDeviceToken?: string;
}

export interface OrderStatusNotificationParams {
  orderId: string;
  orderNumber: string;
  restaurantId: string;
  restaurantName: string;
  customerDeviceToken?: string;
  fulfilmentType?: string;
}

export interface OrderCancelledNotificationParams {
  orderId: string;
  orderNumber: string;
  restaurantId: string;
  restaurantName: string;
  reason?: string;
  customerDeviceToken?: string;
}

export interface ParentCheckoutStatusNotificationParams {
  checkoutId: string;
  checkoutCode: string;
  newStatus: string;
  customerDeviceToken?: string;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @Inject(PUSH_NOTIFICATION_PROVIDER_TOKEN)
    private readonly pushProvider: IPushNotificationProvider,
  ) {}

  private formatPaise(paise: number): string {
    const rupees = paise / 100;
    return rupees % 1 === 0 ? `₹${rupees.toFixed(0)}` : `₹${rupees.toFixed(2)}`;
  }

  // =========================================================================
  // 1. CHECKOUT CREATED NOTIFICATIONS (Customer & Each Participating Restaurant)
  // =========================================================================
  async notifyCheckoutCreated(
    params: CheckoutCreatedNotificationParams,
  ): Promise<boolean> {
    try {
      const { checkoutCode, totalAmountPaise, customerDeviceToken, childOrders } =
        params;

      // 1. Customer Order Confirmation
      if (customerDeviceToken) {
        const customerPayload: NotificationPayload = {
          title: 'Order Placed Successfully',
          body: `Your order #${checkoutCode} (${this.formatPaise(totalAmountPaise)}) was sent to ${childOrders.length} restaurant${childOrders.length > 1 ? 's' : ''}.`,
          data: {
            checkoutCode,
            totalAmountPaise: totalAmountPaise.toString(),
            childOrdersCount: childOrders.length.toString(),
          },
        };
        await this.pushProvider.sendToDevice(customerDeviceToken, customerPayload);
      }

      // 2. Individual Restaurant Incoming Order Alerts (Strict Tenant Scoping)
      for (const child of childOrders) {
        const restaurantTopic = `restaurant_${child.restaurantId}`;
        const restaurantPayload: NotificationPayload = {
          title: `New Order Received: #${child.orderNumber}`,
          body: `Order #${child.orderNumber} with ${child.itemsCount} item${child.itemsCount > 1 ? 's' : ''} (${this.formatPaise(child.totalAmountPaise)}) is awaiting acceptance.`,
          data: {
            orderId: child.id,
            orderNumber: child.orderNumber,
            restaurantId: child.restaurantId,
            totalAmountPaise: child.totalAmountPaise.toString(),
          },
        };
        await this.pushProvider.sendToTopic(restaurantTopic, restaurantPayload);
      }

      return true;
    } catch (err: any) {
      this.logger.error(
        `Failed to dispatch checkout created notifications: ${err.message}. Order lifecycle preserved.`,
      );
      return false;
    }
  }

  // =========================================================================
  // 2. ORDER ACCEPTED BY RESTAURANT
  // =========================================================================
  async notifyOrderAccepted(
    params: OrderAcceptedNotificationParams,
  ): Promise<boolean> {
    try {
      const {
        orderNumber,
        restaurantName,
        estimatedReadyMinutes,
        customerDeviceToken,
      } = params;

      if (!customerDeviceToken) return false;

      const etaText = estimatedReadyMinutes
        ? ` Estimated prep time: ~${estimatedReadyMinutes} mins.`
        : '';

      const payload: NotificationPayload = {
        title: `Order Accepted: ${restaurantName}`,
        body: `Your order #${orderNumber} was accepted by ${restaurantName}.${etaText}`,
        data: {
          orderNumber,
          status: 'ACCEPTED',
          ...(estimatedReadyMinutes
            ? { estimatedReadyMinutes: estimatedReadyMinutes.toString() }
            : {}),
        },
      };

      return await this.pushProvider.sendToDevice(customerDeviceToken, payload);
    } catch (err: any) {
      this.logger.error(
        `Failed to dispatch order accepted notification: ${err.message}. Order lifecycle preserved.`,
      );
      return false;
    }
  }

  // =========================================================================
  // 3. ORDER REJECTED BY RESTAURANT
  // =========================================================================
  async notifyOrderRejected(
    params: OrderRejectedNotificationParams,
  ): Promise<boolean> {
    try {
      const {
        orderNumber,
        restaurantName,
        reason,
        refundInitiated,
        customerDeviceToken,
      } = params;

      if (!customerDeviceToken) return false;

      const refundText = refundInitiated
        ? ' A refund has been automatically initiated.'
        : '';

      const payload: NotificationPayload = {
        title: `Order Update: ${restaurantName}`,
        body: `Order #${orderNumber} could not be accepted: ${reason}.${refundText}`,
        data: {
          orderNumber,
          status: 'REJECTED',
          reason,
          refundInitiated: (refundInitiated ?? false).toString(),
        },
      };

      return await this.pushProvider.sendToDevice(customerDeviceToken, payload);
    } catch (err: any) {
      this.logger.error(
        `Failed to dispatch order rejected notification: ${err.message}. Order lifecycle preserved.`,
      );
      return false;
    }
  }

  // =========================================================================
  // 4. ORDER PREPARATION STARTED
  // =========================================================================
  async notifyOrderPreparing(
    params: OrderStatusNotificationParams,
  ): Promise<boolean> {
    try {
      const { orderNumber, restaurantName, customerDeviceToken } = params;
      if (!customerDeviceToken) return false;

      const payload: NotificationPayload = {
        title: `Kitchen Preparing: ${restaurantName}`,
        body: `Your food for order #${orderNumber} is currently being prepared.`,
        data: { orderNumber, status: 'PREPARING' },
      };

      return await this.pushProvider.sendToDevice(customerDeviceToken, payload);
    } catch (err: any) {
      this.logger.error(
        `Failed to dispatch order preparing notification: ${err.message}. Order lifecycle preserved.`,
      );
      return false;
    }
  }

  // =========================================================================
  // 5. ORDER READY FOR PICKUP / SERVING
  // =========================================================================
  async notifyOrderReadyForPickup(
    params: OrderStatusNotificationParams,
  ): Promise<boolean> {
    try {
      const { orderNumber, restaurantName, fulfilmentType, customerDeviceToken } =
        params;
      if (!customerDeviceToken) return false;

      const actionText =
        fulfilmentType === 'DINE_IN'
          ? 'ready to be served to your table'
          : 'ready for pickup at the counter';

      const payload: NotificationPayload = {
        title: `Order Ready: ${restaurantName}`,
        body: `Order #${orderNumber} is ${actionText}!`,
        data: { orderNumber, status: 'READY_FOR_PICKUP' },
      };

      return await this.pushProvider.sendToDevice(customerDeviceToken, payload);
    } catch (err: any) {
      this.logger.error(
        `Failed to dispatch order ready notification: ${err.message}. Order lifecycle preserved.`,
      );
      return false;
    }
  }

  // =========================================================================
  // 6. ORDER OUT FOR DELIVERY
  // =========================================================================
  async notifyOrderOutForDelivery(
    params: OrderStatusNotificationParams,
  ): Promise<boolean> {
    try {
      const { orderNumber, restaurantName, customerDeviceToken } = params;
      if (!customerDeviceToken) return false;

      const payload: NotificationPayload = {
        title: `Out for Delivery: ${restaurantName}`,
        body: `Your order #${orderNumber} is out for delivery!`,
        data: { orderNumber, status: 'OUT_FOR_DELIVERY' },
      };

      return await this.pushProvider.sendToDevice(customerDeviceToken, payload);
    } catch (err: any) {
      this.logger.error(
        `Failed to dispatch order out for delivery notification: ${err.message}. Order lifecycle preserved.`,
      );
      return false;
    }
  }

  // =========================================================================
  // 7. ORDER FULFILLED / COMPLETED
  // =========================================================================
  async notifyOrderFulfilled(
    params: OrderStatusNotificationParams,
  ): Promise<boolean> {
    try {
      const { orderNumber, restaurantName, customerDeviceToken } = params;
      if (!customerDeviceToken) return false;

      const payload: NotificationPayload = {
        title: `Order Completed: ${restaurantName}`,
        body: `Order #${orderNumber} has been fulfilled. Enjoy your meal!`,
        data: { orderNumber, status: 'FULFILLED' },
      };

      return await this.pushProvider.sendToDevice(customerDeviceToken, payload);
    } catch (err: any) {
      this.logger.error(
        `Failed to dispatch order fulfilled notification: ${err.message}. Order lifecycle preserved.`,
      );
      return false;
    }
  }

  // =========================================================================
  // 8. ORDER CANCELLED BY CUSTOMER (Notify Customer & Kitchen)
  // =========================================================================
  async notifyOrderCancelledByCustomer(
    params: OrderCancelledNotificationParams,
  ): Promise<boolean> {
    try {
      const {
        orderNumber,
        restaurantId,
        restaurantName,
        customerDeviceToken,
      } = params;

      // 1. Notify Customer
      if (customerDeviceToken) {
        const customerPayload: NotificationPayload = {
          title: `Order Cancelled: ${restaurantName}`,
          body: `Your order #${orderNumber} at ${restaurantName} was cancelled successfully.`,
          data: { orderNumber, status: 'CANCELLED_BY_CUSTOMER' },
        };
        await this.pushProvider.sendToDevice(customerDeviceToken, customerPayload);
      }

      // 2. Alert Kitchen Staff Topic (Do Not Prepare)
      const restaurantTopic = `restaurant_${restaurantId}`;
      const restaurantPayload: NotificationPayload = {
        title: `Order Cancelled: #${orderNumber}`,
        body: `Customer cancelled order #${orderNumber}. Do not prepare this order.`,
        data: {
          orderNumber,
          restaurantId,
          status: 'CANCELLED_BY_CUSTOMER',
        },
      };
      await this.pushProvider.sendToTopic(restaurantTopic, restaurantPayload);

      return true;
    } catch (err: any) {
      this.logger.error(
        `Failed to dispatch order cancelled notification: ${err.message}. Order lifecycle preserved.`,
      );
      return false;
    }
  }

  // =========================================================================
  // 9. PARENT CHECKOUT AGGREGATED STATUS (Customer Progress Alert)
  // =========================================================================
  async notifyParentCheckoutStatus(
    params: ParentCheckoutStatusNotificationParams,
  ): Promise<boolean> {
    try {
      const { checkoutCode, newStatus, customerDeviceToken } = params;
      if (!customerDeviceToken) return false;

      let humanStatus = newStatus.replace(/_/g, ' ');
      if (newStatus === 'PARTIALLY_ACCEPTED') {
        humanStatus = 'partially accepted by restaurants';
      } else if (newStatus === 'PARTIALLY_COMPLETED') {
        humanStatus = 'partially completed';
      }

      const payload: NotificationPayload = {
        title: `Order Status: #${checkoutCode}`,
        body: `Your multi-restaurant checkout #${checkoutCode} is now ${humanStatus}.`,
        data: { checkoutCode, status: newStatus },
      };

      return await this.pushProvider.sendToDevice(customerDeviceToken, payload);
    } catch (err: any) {
      this.logger.error(
        `Failed to dispatch parent checkout notification: ${err.message}. Order lifecycle preserved.`,
      );
      return false;
    }
  }

  // =========================================================================
  // 10. BACKWARD COMPATIBLE GENERIC HELPER
  // =========================================================================
  async notifyOrderStateChange(
    deviceToken: string | undefined,
    orderNumber: string,
    newStatus: string,
    restaurantName: string,
  ): Promise<boolean> {
    if (!deviceToken) {
      return false;
    }

    const payload: NotificationPayload = {
      title: `Order Update: ${restaurantName}`,
      body: `Your order #${orderNumber} is now ${newStatus.replace(/_/g, ' ')}.`,
      data: {
        orderNumber,
        status: newStatus,
      },
    };

    try {
      return await this.pushProvider.sendToDevice(deviceToken, payload);
    } catch (err: any) {
      this.logger.error(
        `Failed to dispatch order state notification: ${err.message}. Order lifecycle preserved.`,
      );
      return false;
    }
  }
}


