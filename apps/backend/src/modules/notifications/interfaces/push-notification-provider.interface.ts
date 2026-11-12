export interface NotificationPayload {
  title: string;
  body: string;
  data?: Record<string, string>;
}

export interface IPushNotificationProvider {
  sendToDevice(deviceToken: string, payload: NotificationPayload): Promise<boolean>;
  sendToTopic(topic: string, payload: NotificationPayload): Promise<boolean>;
}

export const PUSH_NOTIFICATION_PROVIDER_TOKEN = 'PUSH_NOTIFICATION_PROVIDER_TOKEN';

