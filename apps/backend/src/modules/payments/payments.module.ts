import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { AuditModule } from '../audit/audit.module';
import { LedgerModule } from '../ledger/ledger.module';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { PaymentReconciliationService } from './payment-reconciliation.service';
import { RazorpayAdapter } from './adapters/razorpay.adapter';
import { PAYMENT_GATEWAY_TOKEN } from './interfaces/payment-gateway.interface';

@Module({
  imports: [DatabaseModule, AuditModule, LedgerModule],
  controllers: [PaymentsController],
  providers: [
    PaymentsService,
    PaymentReconciliationService,
    {
      provide: PAYMENT_GATEWAY_TOKEN,
      useClass: RazorpayAdapter,
    },
  ],
  exports: [PaymentsService, PaymentReconciliationService, PAYMENT_GATEWAY_TOKEN],
})
export class PaymentsModule {}

