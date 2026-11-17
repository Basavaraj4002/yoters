import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { PaymentsModule } from '../payments/payments.module';
import { LedgerModule } from '../ledger/ledger.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { OrdersController } from './orders.controller';
import { RestaurantOrdersController } from './restaurant-orders.controller';
import { OrdersService } from './orders.service';

@Module({
  imports: [DatabaseModule, AuditModule, AuthModule, PaymentsModule, LedgerModule, NotificationsModule],
  controllers: [OrdersController, RestaurantOrdersController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}

