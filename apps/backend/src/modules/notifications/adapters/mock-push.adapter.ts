import { Injectable, Logger } from '@nestjs/common';
import {
  IPushNotificationProvider,
  NotificationPayload,
} from '../interfaces/push-notification-provider.interface';

@Injectable()
export class MockPushAdapter implements IPushNotificationProvider {
  private readonly logger = new Logger(MockPushAdapter.name);

  async sendToDevice(deviceToken: string, payload: NotificationPayload): Promise<boolean> {
    this.logger.log(`[DEV/MOCK PUSH] To: ${deviceToken.slice(0, 10)}... | Title: ${payload.title} | Body: ${payload.body}`);
    return true;
  }

  async sendToTopic(topic: string, payload: NotificationPayload): Promise<boolean> {
    this.logger.log(`[DEV/MOCK PUSH] Topic: ${topic} | Title: ${payload.title} | Body: ${payload.body}`);
    return true;
  }
}

