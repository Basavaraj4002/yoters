import { ConfigService } from '@nestjs/config';
import { FirebasePushAdapter } from './firebase-push.adapter';

describe('FirebasePushAdapter', () => {
  describe('Configuration & Initialization', () => {
    it('detects unconfigured state when credentials are missing', () => {
      const config = {
        get: jest.fn((key: string, def?: any) => {
          if (key === 'environment') return 'development';
          return def;
        }),
      } as unknown as ConfigService;

      const adapter = new FirebasePushAdapter(config);
      expect(adapter.configured).toBe(false);
    });

    it('initializes successfully when complete credentials are provided', () => {
      const config = {
        get: jest.fn((key: string, def?: any) => {
          if (key === 'notifications.firebase.projectId') return 'yoters-prod-fcm';
          if (key === 'notifications.firebase.clientEmail') return 'fcm-admin@yoters-prod.iam.gserviceaccount.com';
          if (key === 'notifications.firebase.privateKey') return '-----BEGIN PRIVATE KEY-----\nMIIEvg...';
          return def;
        }),
      } as unknown as ConfigService;

      const adapter = new FirebasePushAdapter(config);
      expect(adapter.configured).toBe(true);
    });
  });

  describe('sendToDevice - Safety & Fault Isolation', () => {
    it('returns false safely without throwing when unconfigured', async () => {
      const config = {
        get: jest.fn((key: string, def?: any) => def),
      } as unknown as ConfigService;

      const adapter = new FirebasePushAdapter(config);
      const result = await adapter.sendToDevice('sample-token', {
        title: 'Order Accepted',
        body: 'Kitchen is preparing your order',
      });

      expect(result).toBe(false);
    });

    it('rejects empty device token safely', async () => {
      const config = {
        get: jest.fn((key: string, def?: any) => def),
      } as unknown as ConfigService;

      const adapter = new FirebasePushAdapter(config);
      const result = await adapter.sendToDevice('', {
        title: 'Order Ready',
        body: 'Order is ready for pickup',
      });

      expect(result).toBe(false);
    });

    it('handles stale/unregistered token safely without retrying', async () => {
      const config = {
        get: jest.fn((key: string, def?: any) => {
          if (key === 'notifications.firebase.projectId') return 'yoters-prod';
          if (key === 'notifications.firebase.clientEmail') return 'admin@yoters.iam';
          if (key === 'notifications.firebase.privateKey') return 'key12345';
          return def;
        }),
      } as unknown as ConfigService;

      const adapter = new FirebasePushAdapter(config);
      jest.spyOn<any, any>(adapter, 'dispatchFcmMessage').mockRejectedValue({
        code: 'messaging/registration-token-not-registered',
        message: 'The registration token is not registered',
      });

      const result = await adapter.sendToDevice('stale-device-token-1234567890', {
        title: 'Order Status',
        body: 'Your order is out for delivery',
      });

      expect(result).toBe(false);
    });

    it('retries on transient failure up to maxRetries and isolates errors from order lifecycle', async () => {
      const config = {
        get: jest.fn((key: string, def?: any) => {
          if (key === 'notifications.firebase.projectId') return 'yoters-prod';
          if (key === 'notifications.firebase.clientEmail') return 'admin@yoters.iam';
          if (key === 'notifications.firebase.privateKey') return 'key12345';
          return def;
        }),
      } as unknown as ConfigService;

      const adapter = new FirebasePushAdapter(config);
      const dispatchSpy = jest
        .spyOn<any, any>(adapter, 'dispatchFcmMessage')
        .mockRejectedValue(new Error('Transient network timeout'));

      const result = await adapter.sendToDevice('device-token-1234567890', {
        title: 'Order Status',
        body: 'Status update',
      }, 2);

      expect(result).toBe(false);
      // Attempt 0, retry 1, retry 2 = 3 calls total
      expect(dispatchSpy).toHaveBeenCalledTimes(3);
    });
  });
});

