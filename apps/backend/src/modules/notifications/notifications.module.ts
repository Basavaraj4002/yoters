import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  PUSH_NOTIFICATION_PROVIDER_TOKEN,
} from './interfaces/push-notification-provider.interface';
import { FirebasePushAdapter } from './adapters/firebase-push.adapter';
import { MockPushAdapter } from './adapters/mock-push.adapter';
import { NotificationsService } from './notifications.service';

@Module({
  providers: [
    NotificationsService,
    {
      provide: PUSH_NOTIFICATION_PROVIDER_TOKEN,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const isProd =
          config.get<string>('environment') === 'production' ||
          process.env.NODE_ENV === 'production';
        const projectId = config.get<string>('notifications.firebase.projectId', '');

        if (projectId && !projectId.startsWith('placeholder')) {
          return new FirebasePushAdapter(config);
        }
        return new MockPushAdapter();
      },
    },
  ],
  exports: [NotificationsService, PUSH_NOTIFICATION_PROVIDER_TOKEN],
})
export class NotificationsModule {}

