import { Injectable, Logger } from '@nestjs/common';
import {
  IPushNotificationProvider,
  NotificationPayload,
} from '../interfaces/push-notification-provider.interface';

@Injectable()
export class MockPushAdapter implements IPushNotificationProvider {
  private readonly logger = new Logger(MockPushAdapter.name);

  public readonly sentDeviceMessages: Array<{
    deviceToken: string;
    payload: NotificationPayload;
  }> = [];

  public readonly sentTopicMessages: Array<{
    topic: string;
    payload: NotificationPayload;
  }> = [];

  async sendToDevice(
    deviceToken: string,
    payload: NotificationPayload,
  ): Promise<boolean> {
    this.sentDeviceMessages.push({ deviceToken, payload });
    this.logger.log(
      `[DEV/MOCK PUSH] To: ${deviceToken.slice(0, 10)}... | Title: ${payload.title} | Body: ${payload.body}`,
    );
    return true;
  }

  async sendToTopic(
    topic: string,
    payload: NotificationPayload,
  ): Promise<boolean> {
    this.sentTopicMessages.push({ topic, payload });
    this.logger.log(
      `[DEV/MOCK PUSH] Topic: ${topic} | Title: ${payload.title} | Body: ${payload.body}`,
    );
    return true;
  }

  clear(): void {
    this.sentDeviceMessages.length = 0;
    this.sentTopicMessages.length = 0;
  }
}


