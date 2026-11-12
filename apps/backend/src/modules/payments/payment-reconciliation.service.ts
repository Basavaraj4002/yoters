import {
  Injectable,
  Inject,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  IPaymentGateway,
  PAYMENT_GATEWAY_TOKEN,
  GatewayPaymentDetails,
} from './interfaces/payment-gateway.interface';
import { PaymentStatus, CheckoutStatus, PaymentMethod } from '@prisma/client';

export interface ReconciliationSummary {
  checkedCount: number;
  recoveredCount: number;
  failedCount: number;
  expiredCount: number;
  pendingCount: number;
  errorsCount: number;
}

@Injectable()
export class PaymentReconciliationService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PaymentReconciliationService.name);
  private isReconciling = false;
  private intervalTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly configService: ConfigService,
    @Inject(PAYMENT_GATEWAY_TOKEN)
    private readonly paymentGateway: IPaymentGateway,
  ) {}

  onModuleInit() {
    const isEnabled = this.configService.get<string>('RECONCILIATION_ENABLED', 'true') !== 'false';
    const intervalMs = parseInt(
      this.configService.get<string>('RECONCILIATION_INTERVAL_MS', `${15 * 60 * 1000}`),
      10,
    );

    if (isEnabled && process.env.NODE_ENV !== 'test') {
      this.logger.log(`Starting Payment Reconciliation background timer (Interval: ${intervalMs / 1000}s)`);
      this.intervalTimer = setInterval(() => {
        this.reconcileStaleCheckouts().catch((err) => {
          this.logger.error(`Unhandled error during scheduled reconciliation: ${err.message}`, err.stack);
        });
      }, intervalMs);
    }
  }

  onModuleDestroy() {
    if (this.intervalTimer) {
      clearInterval(this.intervalTimer);
      this.intervalTimer = null;
      this.logger.log('Payment Reconciliation background timer stopped');
    }
  }

  /**
   * Reconciles stale checkouts in PAYMENT_PENDING state against the payment gateway.
   * Safe against overlapping runs, maintains atomic transactions, and never reverses captured payments.
   *
   * @param staleThresholdMinutes Time elapsed before a pending checkout is eligible for reconciliation (default 15 mins)
   * @param expirationThresholdMinutes Time elapsed before an unpaid checkout is marked cancelled (default 60 mins)
   */
  async reconcileStaleCheckouts(
    staleThresholdMinutes = 15,
    expirationThresholdMinutes = 60,
  ): Promise<ReconciliationSummary> {
    if (this.isReconciling) {
      this.logger.warn('Reconciliation job is already in progress. Skipping overlapping execution.');
      return {
        checkedCount: 0,
        recoveredCount: 0,
        failedCount: 0,
        expiredCount: 0,
        pendingCount: 0,
        errorsCount: 0,
      };
    }

    this.isReconciling = true;
    const summary: ReconciliationSummary = {
      checkedCount: 0,
      recoveredCount: 0,
      failedCount: 0,
      expiredCount: 0,
      pendingCount: 0,
      errorsCount: 0,
    };

    try {
      const now = new Date();
      const staleCutoff = new Date(now.getTime() - staleThresholdMinutes * 60 * 1000);
      const expirationCutoff = new Date(now.getTime() - expirationThresholdMinutes * 60 * 1000);

      // Query only checkouts that are PAYMENT_PENDING and online payment method
      const staleCheckouts = await this.prisma.checkout.findMany({
        where: {
          status: CheckoutStatus.PAYMENT_PENDING,
          paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
          createdAt: { lte: staleCutoff },
        },
        include: {
          payment: true,
        },
      });

      summary.checkedCount = staleCheckouts.length;
      this.logger.log(`Found ${staleCheckouts.length} stale checkouts eligible for payment reconciliation`);

      for (const checkout of staleCheckouts) {
        try {
          await this.reconcileSingleCheckout(checkout, expirationCutoff, summary);
        } catch (itemErr: any) {
          summary.errorsCount++;
          this.logger.error(`Error reconciling checkout ${checkout.id}: ${itemErr.message}`, itemErr.stack);
        }
      }

      this.logger.log(
        `Reconciliation run complete: ${summary.checkedCount} checked, ${summary.recoveredCount} recovered, ` +
        `${summary.failedCount} failed, ${summary.expiredCount} expired, ${summary.pendingCount} pending, ${summary.errorsCount} errors.`,
      );

      return summary;
    } finally {
      this.isReconciling = false;
    }
  }

  private async reconcileSingleCheckout(
    checkout: any,
    expirationCutoff: Date,
    summary: ReconciliationSummary,
  ): Promise<void> {
    const payment = checkout.payment;

    // RULE 1: Never reverse or alter an already CAPTURED payment
    if (!payment || payment.status === PaymentStatus.CAPTURED) {
      summary.pendingCount++;
      return;
    }

    // If no gateway order exists and it is past expiration cutoff, expire checkout
    if (!payment.gatewayOrderId) {
      if (checkout.createdAt <= expirationCutoff) {
        await this.expireUnpaidCheckout(checkout, payment, 'Missing gateway order past expiration window');
        summary.expiredCount++;
      } else {
        summary.pendingCount++;
      }
      return;
    }

    // RULE 2: Query authoritative gateway status
    let gatewayPayments: GatewayPaymentDetails[] = [];
    if (typeof this.paymentGateway.fetchOrderPayments === 'function') {
      try {
        gatewayPayments = await this.paymentGateway.fetchOrderPayments(payment.gatewayOrderId);
      } catch (gwErr: any) {
        this.logger.warn(`Failed to fetch gateway order payments for ${payment.gatewayOrderId}: ${gwErr.message}`);
        summary.pendingCount++;
        return;
      }
    } else if (payment.gatewayPaymentId && typeof this.paymentGateway.fetchPayment === 'function') {
      const single = await this.paymentGateway.fetchPayment(payment.gatewayPaymentId);
      if (single) gatewayPayments = [single];
    }

    // RULE 3: Check for captured gateway payment matching exact amount
    const capturedPayment = gatewayPayments.find(
      (p) => p.status === 'captured' && p.amountPaise === checkout.totalAmountPaise,
    );

    if (capturedPayment) {
      // Payment was captured on gateway but notification was missed: RECOVER
      await this.recoverCapturedPayment(checkout, payment, capturedPayment);
      summary.recoveredCount++;
      return;
    }

    // RULE 4: If all gateway attempts definitely failed
    const allFailed =
      gatewayPayments.length > 0 &&
      gatewayPayments.every((p) => p.status === 'failed');

    if (allFailed) {
      await this.markPaymentFailed(checkout, payment, 'All gateway payment attempts failed');
      summary.failedCount++;
      return;
    }

    // RULE 5: If past expiration cutoff with no captured payment, cancel checkout
    if (checkout.createdAt <= expirationCutoff) {
      await this.expireUnpaidCheckout(checkout, payment, 'Payment pending past expiration threshold');
      summary.expiredCount++;
    } else {
      summary.pendingCount++;
    }
  }

  private async recoverCapturedPayment(
    checkout: any,
    payment: any,
    capturedGatewayPayment: GatewayPaymentDetails,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      // Re-verify payment row inside transaction to prevent race conditions
      const currentPayment = await tx.payment.findUnique({
        where: { id: payment.id },
      });

      if (!currentPayment || currentPayment.status === PaymentStatus.CAPTURED) {
        return;
      }

      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.CAPTURED,
          gatewayPaymentId: capturedGatewayPayment.gatewayPaymentId,
        },
      });

      await tx.checkout.update({
        where: { id: checkout.id },
        data: {
          status: CheckoutStatus.CONFIRMED,
        },
      });

      await tx.paymentEvent.create({
        data: {
          paymentId: payment.id,
          eventType: 'payment.reconciliation_recovered',
          payload: {
            gatewayOrderId: payment.gatewayOrderId,
            gatewayPaymentId: capturedGatewayPayment.gatewayPaymentId,
            amountPaise: capturedGatewayPayment.amountPaise,
            reconciledAt: new Date().toISOString(),
          },
        },
      });
    });

    await this.auditService.logAction({
      actorId: checkout.userId,
      action: 'RECONCILIATION_PAYMENT_CAPTURED',
      resourceType: 'payment',
      resourceId: payment.id,
      payload: {
        checkoutId: checkout.id,
        gatewayOrderId: payment.gatewayOrderId,
        gatewayPaymentId: capturedGatewayPayment.gatewayPaymentId,
      },
    });

    this.logger.log(`[RECONCILIATION] Successfully recovered captured payment for checkout ${checkout.id}`);
  }

  private async markPaymentFailed(
    checkout: any,
    payment: any,
    reason: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const current = await tx.payment.findUnique({ where: { id: payment.id } });
      if (current?.status === PaymentStatus.CAPTURED) return; // Never touch captured

      await tx.payment.update({
        where: { id: payment.id },
        data: { status: PaymentStatus.FAILED },
      });

      await tx.checkout.update({
        where: { id: checkout.id },
        data: { status: CheckoutStatus.CANCELLED },
      });

      await tx.paymentEvent.create({
        data: {
          paymentId: payment.id,
          eventType: 'payment.reconciliation_failed',
          payload: { reason, timestamp: new Date().toISOString() },
        },
      });
    });

    this.logger.log(`[RECONCILIATION] Marked checkout ${checkout.id} and payment ${payment.id} as FAILED (${reason})`);
  }

  private async expireUnpaidCheckout(
    checkout: any,
    payment: any,
    reason: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const current = await tx.payment.findUnique({ where: { id: payment.id } });
      if (current?.status === PaymentStatus.CAPTURED) return; // Never touch captured

      await tx.payment.update({
        where: { id: payment.id },
        data: { status: PaymentStatus.FAILED },
      });

      await tx.checkout.update({
        where: { id: checkout.id },
        data: { status: CheckoutStatus.CANCELLED },
      });

      await tx.paymentEvent.create({
        data: {
          paymentId: payment.id,
          eventType: 'payment.reconciliation_expired',
          payload: { reason, timestamp: new Date().toISOString() },
        },
      });
    });

    this.logger.log(`[RECONCILIATION] Expired stale checkout ${checkout.id} (${reason})`);
  }
}

