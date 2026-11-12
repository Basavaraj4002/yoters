import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { MenuModule } from '../menu/menu.module';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { QrModule } from '../qr/qr.module';
import { CheckoutController } from './checkout.controller';
import { CheckoutService } from './checkout.service';

@Module({
  imports: [DatabaseModule, MenuModule, AuditModule, AuthModule, QrModule],
  controllers: [CheckoutController],
  providers: [CheckoutService],
  exports: [CheckoutService],
})
export class CheckoutModule {}

