import { Injectable, Inject, Logger } from '@nestjs/common';
import {
  IPushNotificationProvider,
  PUSH_NOTIFICATION_PROVIDER_TOKEN,
  NotificationPayload,
} from './interfaces/push-notification-provider.interface';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @Inject(PUSH_NOTIFICATION_PROVIDER_TOKEN)
    private readonly pushProvider: IPushNotificationProvider,
  ) {}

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
      // Guaranteed fault isolation: Notification dispatch failures NEVER throw or corrupt order lifecycle
      return await this.pushProvider.sendToDevice(deviceToken, payload);
    } catch (err: any) {
      this.logger.error(`Failed to dispatch order state notification: ${err.message}. Order lifecycle preserved.`);
      return false;
    }
  }
}

