import {
  Injectable,
  Inject,
  Optional,
  NotFoundException,
  BadRequestException,
  UnauthorizedException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { LedgerService } from '../ledger/ledger.service';
import {
  IPaymentGateway,
  PAYMENT_GATEWAY_TOKEN,
} from './interfaces/payment-gateway.interface';
import { VerifyPaymentDto } from './dto/payment.dto';
import { PaymentStatus, CheckoutStatus, PaymentMethod, RefundStatus, Prisma } from '@prisma/client';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    @Inject(PAYMENT_GATEWAY_TOKEN)
    private readonly paymentGateway: IPaymentGateway,
    @Optional()
    private readonly configService?: ConfigService,
    @Optional()
    private readonly ledgerService?: LedgerService,
  ) {}

  async getPublicKeyId(): Promise<string> {
    await this.paymentGateway.refreshCredentials?.();
    return (
      this.paymentGateway.getPublicKeyId?.() ||
      this.configService?.get<string>('razorpay.keyId') ||
      'rzp_test_placeholderKey'
    );
  }

  async createPaymentOrder(checkoutId: string, userId: string) {
    const checkout = await this.prisma.checkout.findUnique({
      where: { id: checkoutId },
      include: { payment: true },
    });

    if (!checkout || checkout.userId !== userId) {
      throw new NotFoundException('Checkout not found');
    }

    if (checkout.paymentMethod !== PaymentMethod.ONLINE_RAZORPAY) {
      throw new BadRequestException('Checkout payment method is not configured for online payments');
    }

    if (checkout.payment?.status === PaymentStatus.CAPTURED) {
      throw new BadRequestException('Checkout has already been paid and captured');
    }

    await this.paymentGateway.refreshCredentials?.();

    // Reuse existing gateway order when the same checkout is retried (prevents duplicate gateway orders)
    if (checkout.payment?.gatewayOrderId && checkout.payment.status === PaymentStatus.PENDING) {
      this.logger.log(`Reusing existing pending gateway order ${checkout.payment.gatewayOrderId} for checkout ${checkoutId}`);
      return {
        gatewayOrderId: checkout.payment.gatewayOrderId,
        amountPaise: checkout.totalAmountPaise,
        currency: 'INR',
        keyId:
          this.paymentGateway.getPublicKeyId?.() ||
          this.configService?.get<string>('razorpay.keyId') ||
          'rzp_test_placeholderKey',
      };
    }

    const gatewayResult = await this.paymentGateway.createOrder({
      checkoutId: checkout.id,
      amountPaise: checkout.totalAmountPaise,
      currency: 'INR',
      notes: {
        checkoutCode: checkout.checkoutCode,
        userId,
      },
    });

    // Update payment record with generated gateway order ID
    await this.prisma.payment.update({
      where: { checkoutId: checkout.id },
      data: {
        gatewayOrderId: gatewayResult.gatewayOrderId,
        status: PaymentStatus.PENDING,
      },
    });

    return gatewayResult;
  }

  async verifyPaymentSignature(userId: string, dto: VerifyPaymentDto) {
    const { checkoutId, gatewayOrderId, gatewayPaymentId, gatewaySignature } = dto;

    const payment = await this.prisma.payment.findUnique({
      where: { checkoutId },
      include: {
        checkout: {
          include: {
            orders: {
              select: { restaurantId: true, totalAmountPaise: true },
            },
          },
        },
      },
    });

    if (!payment || payment.checkout.userId !== userId) {
      throw new NotFoundException('Payment record not found');
    }

    if (payment.gatewayOrderId && payment.gatewayOrderId !== gatewayOrderId) {
      throw new BadRequestException('Mismatched gateway order ID for this checkout');
    }

    if (payment.status === PaymentStatus.CAPTURED) {
      this.logger.log(`Payment for checkout ${checkoutId} is already captured. Returning idempotent confirmation.`);
      return {
        success: true,
        message: 'Payment already verified and captured',
        checkoutId,
        status: PaymentStatus.CAPTURED,
      };
    }

    await this.paymentGateway.refreshCredentials?.();
    const isValid = this.paymentGateway.verifyPaymentSignature({
      gatewayOrderId,
      gatewayPaymentId,
      signature: gatewaySignature,
    });

    if (!isValid) {
      this.logger.warn(`Invalid payment signature attempt for checkout ${checkoutId} by user ${userId}`);
      throw new BadRequestException('Invalid payment signature verification failed');
    }

    // Execute atomic capture update
    await this.prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.CAPTURED,
          gatewayPaymentId,
          gatewaySignature,
        },
      });

      await tx.checkout.update({
        where: { id: checkoutId },
        data: {
          status: CheckoutStatus.CONFIRMED,
        },
      });

      await tx.paymentEvent.create({
        data: {
          paymentId: payment.id,
          eventType: 'payment.client_verified',
          payload: {
            gatewayOrderId,
            gatewayPaymentId,
            verifiedAt: new Date().toISOString(),
          },
        },
      });

      if (this.ledgerService) {
        await this.ledgerService.recordOnlinePaymentCaptured(
          {
            paymentId: payment.id,
            checkoutId,
            amountPaise: payment.amountPaise,
            checkoutCode: payment.checkout.checkoutCode,
            childOrders:
              payment.checkout.orders?.map((o) => ({
                restaurantId: o.restaurantId,
                amountPaise: o.totalAmountPaise,
              })) || [],
          },
          tx,
        );
      }
    });

    await this.auditService.logAction({
      actorId: userId,
      action: 'PAYMENT_CAPTURED',
      resourceType: 'payment',
      resourceId: payment.id,
      payload: { checkoutId, gatewayPaymentId, amount: payment.amountPaise },
    });

    return {
      success: true,
      message: 'Payment verified and captured successfully',
      checkoutId,
      status: PaymentStatus.CAPTURED,
    };
  }

  async processWebhook(rawBody: string | Buffer, signature: string, headerEventId?: string) {
    await this.paymentGateway.refreshCredentials?.();
    const isValid = this.paymentGateway.verifyWebhookSignature(rawBody, signature);
    if (!isValid) {
      this.logger.warn('Rejected Razorpay webhook with invalid signature');
      throw new UnauthorizedException('Invalid Razorpay webhook signature');
    }

    let event: any;
    try {
      const bodyString = typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8');
      event = JSON.parse(bodyString);
    } catch {
      throw new BadRequestException('Malformed webhook JSON payload');
    }

    const payloadPayment = event.payload?.payment?.entity;
    const payloadRefund = event.payload?.refund?.entity;
    const eventType = event.event;
    const eventId =
      event.id ||
      event.event_id ||
      headerEventId ||
      (eventType && (payloadRefund?.id || payloadPayment?.id)
        ? `${eventType}:${payloadRefund?.id || payloadPayment?.id}`
        : undefined);

    if (!eventId || !eventType) {
      return { received: true, ignored: true };
    }

    // Idempotency verification: Check if event was already processed
    const existingEvent = await this.prisma.paymentEvent.findUnique({
      where: { gatewayEventId: eventId },
    });

    if (existingEvent) {
      this.logger.log(`[IDEMPOTENT DUPLICATE] Webhook event ${eventId} already processed. Skipping.`);
      return { received: true, idempotent: true };
    }

    const gatewayOrderId = payloadPayment?.order_id;
    const gatewayPaymentId = payloadPayment?.id || payloadRefund?.payment_id;

    if (!gatewayOrderId && !gatewayPaymentId) {
      this.logger.log(`Webhook event ${eventType} has no associated gateway order or payment ID. Recorded.`);
      return { received: true };
    }

    const payment = await this.prisma.payment.findFirst({
      where: gatewayOrderId ? { gatewayOrderId } : { gatewayPaymentId },
      include: {
        checkout: {
          include: {
            orders: {
              select: { restaurantId: true, totalAmountPaise: true },
            },
          },
        },
      },
    });

    if (!payment) {
      this.logger.warn(`No payment found for gateway order ID ${gatewayOrderId} in webhook ${eventId}`);
      return { received: true };
    }

    await this.prisma.$transaction(async (tx) => {
      // Record event for audit and idempotency
      await tx.paymentEvent.create({
        data: {
          paymentId: payment.id,
          eventType,
          gatewayEventId: eventId,
          payload: event,
        },
      });

      if (eventType === 'payment.captured' || eventType === 'order.paid') {
        await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: PaymentStatus.CAPTURED,
            gatewayPaymentId: gatewayPaymentId || payment.gatewayPaymentId,
          },
        });

        await tx.checkout.update({
          where: { id: payment.checkoutId },
          data: {
            status: CheckoutStatus.CONFIRMED,
          },
        });

        if (this.ledgerService && payment.checkout) {
          await this.ledgerService.recordOnlinePaymentCaptured(
            {
              paymentId: payment.id,
              checkoutId: payment.checkoutId,
              amountPaise: payment.amountPaise,
              checkoutCode: payment.checkout.checkoutCode,
              childOrders:
                payment.checkout.orders?.map((o) => ({
                  restaurantId: o.restaurantId,
                  amountPaise: o.totalAmountPaise,
                })) || [],
            },
            tx,
          );
        }
      } else if (eventType === 'payment.failed') {
        await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: PaymentStatus.FAILED,
          },
        });

        await tx.checkout.update({
          where: { id: payment.checkoutId },
          data: {
            status: CheckoutStatus.CANCELLED,
          },
        });
      } else if (eventType === 'refund.processed') {
        const payloadRefundId = event.payload?.refund?.entity?.id;
        const receipt = event.payload?.refund?.entity?.receipt;
        if (payloadRefundId) {
          if (receipt) {
            await tx.refund.updateMany({
              where: {
                OR: [
                  { gatewayRefundId: payloadRefundId },
                  { id: receipt },
                ],
              },
              data: {
                gatewayRefundId: payloadRefundId,
                status: RefundStatus.PROCESSED,
              },
            });
          } else {
            await tx.refund.updateMany({
              where: { gatewayRefundId: payloadRefundId },
              data: { status: RefundStatus.PROCESSED },
            });
          }

          const processedRefunds = await tx.refund.findMany({
            where: {
              paymentId: payment.id,
              status: RefundStatus.PROCESSED,
            },
          });
          const totalRefundedPaise = (processedRefunds || []).reduce((sum, r) => sum + r.amountPaise, 0);
          const newStatus =
            totalRefundedPaise >= payment.amountPaise
              ? PaymentStatus.REFUNDED
              : PaymentStatus.PARTIALLY_REFUNDED;

          await tx.payment.update({
            where: { id: payment.id },
            data: { status: newStatus },
          });

          if (this.ledgerService) {
            for (const r of processedRefunds) {
              await this.ledgerService.recordRefundProcessedEntry(
                {
                  refundId: r.id,
                  orderId: r.orderId,
                  paymentId: payment.id,
                  amountPaise: r.amountPaise,
                  reason: r.reason || 'Webhook processed refund',
                },
                tx,
              );
            }
          }
        }
      } else if (eventType === 'refund.failed') {
        const payloadRefundId = event.payload?.refund?.entity?.id;
        const receipt = event.payload?.refund?.entity?.receipt;
        if (payloadRefundId) {
          if (receipt) {
            await tx.refund.updateMany({
              where: {
                OR: [
                  { gatewayRefundId: payloadRefundId },
                  { id: receipt },
                ],
              },
              data: {
                gatewayRefundId: payloadRefundId,
                status: RefundStatus.FAILED,
              },
            });
          } else {
            await tx.refund.updateMany({
              where: { gatewayRefundId: payloadRefundId },
              data: { status: RefundStatus.FAILED },
            });
          }
        }
      }
    });

    this.logger.log(`Webhook event ${eventType} (${eventId}) processed successfully for payment ${payment.id}`);
    return { received: true, processed: true };
  }

  async initiateOrderRefund(
    orderId: string,
    amountPaise: number,
    reason: string,
    actorId: string,
    ipAddress?: string,
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        checkout: {
          include: { payment: true },
        },
      },
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    const payment = order.checkout?.payment;
    if (!payment) {
      this.logger.warn(`No payment record found for order ${orderId}. Refund skipped.`);
      return { skipped: true, reason: 'No payment record found' };
    }

    // Cash orders have not collected online money; skip gateway refund
    if (payment.paymentMethod === PaymentMethod.CASH) {
      this.logger.log(`Order ${orderId} was paid via CASH. No gateway refund needed.`);
      return { skipped: true, reason: 'Cash order - no online payment captured' };
    }

    if (
      payment.status !== PaymentStatus.CAPTURED &&
      payment.status !== PaymentStatus.PARTIALLY_REFUNDED
    ) {
      this.logger.warn(`Payment ${payment.id} for order ${orderId} is not in CAPTURED or PARTIALLY_REFUNDED state (${payment.status}). Cannot refund.`);
      return { skipped: true, reason: `Payment status is ${payment.status}, not CAPTURED or PARTIALLY_REFUNDED` };
    }

    if (!payment.gatewayPaymentId) {
      throw new BadRequestException('Payment missing gateway payment ID');
    }

    // ATOMIC RESERVATION TRANSACTION WITH ROW-LEVEL LOCK
    // Lock the parent payment row with SELECT ... FOR UPDATE to prevent race conditions across concurrent refund requests
    const reservationResult = await this.prisma.$transaction(async (tx) => {
      // 1. Lock payment row with SELECT ... FOR UPDATE
      if (typeof tx.$queryRaw === 'function') {
        try {
          await tx.$queryRaw`SELECT id FROM "payments" WHERE id = ${payment.id}::uuid FOR UPDATE`;
        } catch (e: any) {
          this.logger.debug(`Row lock query note: ${e.message}`);
        }
      }

      // 2. Check if an active or processed refund already exists for this child order (idempotency)
      const existingOrderRefund = await tx.refund.findFirst({
        where: {
          orderId,
          status: { in: [RefundStatus.INITIATED, RefundStatus.PENDING, RefundStatus.PROCESSED] },
        },
      });

      if (existingOrderRefund) {
        if (existingOrderRefund.status === RefundStatus.INITIATED) {
          // In-flight retry for an uncertain or timed-out refund request:
          // Reuse existing reservation record with same ID (stable idempotency key) without subtracting balance again
          return {
            isDuplicate: false,
            isRetry: true,
            refund: existingOrderRefund,
          };
        }

        return {
          isDuplicate: true,
          isRetry: false,
          refund: existingOrderRefund,
          reason:
            existingOrderRefund.status === RefundStatus.PROCESSED
              ? 'Refund already initiated or processed for this order'
              : 'Refund is pending gateway settlement',
        };
      }

      // 3. Atomic calculation of refundable balance (excluding FAILED refunds)
      const activeRefunds = await tx.refund.findMany({
        where: {
          paymentId: payment.id,
          status: { in: [RefundStatus.INITIATED, RefundStatus.PENDING, RefundStatus.PROCESSED] },
        },
      });

      const alreadyRefundedPaise = (activeRefunds || []).reduce((sum, r) => sum + r.amountPaise, 0);
      const remainingBalancePaise = payment.amountPaise - alreadyRefundedPaise;

      if (amountPaise > remainingBalancePaise) {
        throw new BadRequestException(
          `Refund amount ₹${(amountPaise / 100).toFixed(2)} exceeds remaining refundable balance ₹${(remainingBalancePaise / 100).toFixed(2)}`,
        );
      }

      // 4. Reserve refund amount in database by creating record in INITIATED status
      const createdRefund = await tx.refund.create({
        data: {
          paymentId: payment.id,
          orderId: order.id,
          amountPaise,
          status: RefundStatus.INITIATED,
          reason,
        },
      });

      return {
        isDuplicate: false,
        isRetry: false,
        refund: createdRefund,
      };
    });

    if (reservationResult.isDuplicate) {
      this.logger.warn(`Refund already exists for order ${orderId} (Status: ${reservationResult.refund.status}). Skipping duplicate.`);
      return {
        skipped: true,
        refund: reservationResult.refund,
        reason: reservationResult.reason || 'Refund already initiated or processed for this order',
      };
    }

    const refundRecord = reservationResult.refund;

    try {
      // 2. Dispatch gateway refund request using stable reservation ID as idempotencyKey
      const gatewayResult = await this.paymentGateway.createRefund({
        gatewayPaymentId: payment.gatewayPaymentId,
        amountPaise: refundRecord.amountPaise || amountPaise,
        idempotencyKey: refundRecord.id,
        reason,
        notes: {
          orderNumber: order.orderNumber,
          orderId: order.id,
          checkoutId: order.checkoutId,
        },
      });

      // 3. Update refund status
      const updatedRefund = await this.prisma.refund.update({
        where: { id: refundRecord.id },
        data: {
          gatewayRefundId: gatewayResult.gatewayRefundId,
          status: gatewayResult.status === 'PROCESSED' ? RefundStatus.PROCESSED : RefundStatus.PENDING,
        },
      });

      if (updatedRefund.status === RefundStatus.PROCESSED) {
        const processedRefunds = await this.prisma.refund.findMany({
          where: {
            paymentId: payment.id,
            status: RefundStatus.PROCESSED,
          },
        });
        const totalRefundedPaise = (processedRefunds || []).reduce((sum, r) => sum + r.amountPaise, 0);
        const newStatus =
          totalRefundedPaise >= payment.amountPaise
            ? PaymentStatus.REFUNDED
            : PaymentStatus.PARTIALLY_REFUNDED;

        await this.prisma.payment.update({
          where: { id: payment.id },
          data: { status: newStatus },
        });

        if (this.ledgerService) {
          await this.ledgerService.recordRefundProcessedEntry({
            refundId: updatedRefund.id,
            orderId: order.id,
            paymentId: payment.id,
            amountPaise: refundRecord.amountPaise,
            reason,
          });
        }
      }

      await this.auditService.logAction({
        actorId,
        action: reservationResult.isRetry ? 'REFUND_RETRY_PROCESSED' : 'REFUND_PROCESSED',
        resourceType: 'refund',
        resourceId: updatedRefund.id,
        payload: {
          orderId,
          paymentId: payment.id,
          amountPaise: refundRecord.amountPaise,
          gatewayRefundId: gatewayResult.gatewayRefundId,
          reason,
          isRetry: reservationResult.isRetry,
        },
        ipAddress,
      });

      return {
        success: true,
        refund: updatedRefund,
        isRetry: reservationResult.isRetry,
      };
    } catch (err: any) {
      const isTimeoutOrNetwork =
        err.name === 'TimeoutError' ||
        err.code === 'ETIMEDOUT' ||
        err.code === 'ECONNRESET' ||
        err.code === 'ECONNABORTED' ||
        /timeout|timed out|network|econnrefused/i.test(err.message || '');

      if (isTimeoutOrNetwork) {
        // UNCERTAIN OUTCOME: Network connection timed out before application received response.
        // Keep status as INITIATED with reservation intact so a subsequent retry or reconciliation
        // will reuse the exact same idempotency identity without double-refunding.
        this.logger.warn(
          `Gateway refund timed out for order ${orderId} (Refund: ${refundRecord?.id}). Kept in INITIATED state for safe retry: ${err.message}`,
        );
        throw new BadRequestException(
          `Gateway refund request timed out. Refund remains in INITIATED state for safe retry: ${err.message}`,
        );
      } else {
        // DEFINITIVE GATEWAY REJECTION (e.g. 4xx error):
        // Mark refund as FAILED so that the reserved balance is released for subsequent attempts.
        if (refundRecord?.id) {
          await this.prisma.refund.update({
            where: { id: refundRecord.id },
            data: {
              status: RefundStatus.FAILED,
            },
          });
        }

        this.logger.error(`Gateway refund definitively failed for order ${orderId}: ${err.message}`);
        throw new BadRequestException(`Gateway refund initiation failed: ${err.message}`);
      }
    }
  }

  async getRefundsByOrderId(orderId: string) {
    return this.prisma.refund.findMany({
      where: { orderId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async adminInitiateRefund(params: {
    orderId: string;
    amountPaise: number;
    reason: string;
    actorId: string;
    ipAddress?: string;
  }) {
    return this.initiateOrderRefund(
      params.orderId,
      params.amountPaise,
      `[ADMIN OVERRIDE] ${params.reason}`,
      params.actorId,
      params.ipAddress,
    );
  }

  async getAdminPayments(query: {
    status?: PaymentStatus;
    paymentMethod?: PaymentMethod;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.PaymentWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.paymentMethod) where.paymentMethod = query.paymentMethod;

    const [items, total] = await Promise.all([
      this.prisma.payment.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          checkout: {
            select: {
              id: true,
              checkoutCode: true,
              userId: true,
              status: true,
              orders: {
                select: {
                  id: true,
                  orderNumber: true,
                  restaurantId: true,
                  totalAmountPaise: true,
                  restaurant: { select: { id: true, name: true } },
                },
              },
            },
          },
          refunds: true,
        },
      }),
      this.prisma.payment.count({ where }),
    ]);

    return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async getAdminCashCollections(query: {
    restaurantId?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.CashCollectionWhereInput = {};
    if (query.restaurantId) {
      where.order = { restaurantId: query.restaurantId };
    }

    const [items, total] = await Promise.all([
      this.prisma.cashCollection.findMany({
        where,
        skip,
        take: limit,
        orderBy: { collectedAt: 'desc' },
        include: {
          order: {
            select: {
              id: true,
              orderNumber: true,
              restaurantId: true,
              totalAmountPaise: true,
              restaurant: { select: { id: true, name: true } },
            },
          },
          collector: {
            select: {
              id: true,
              phone: true,
              profile: { select: { firstName: true, lastName: true } },
            },
          },
        },
      }),
      this.prisma.cashCollection.count({ where }),
    ]);

    return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async getAdminRefunds(query: {
    status?: RefundStatus;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.RefundWhereInput = {};
    if (query.status) where.status = query.status;

    const [items, total] = await Promise.all([
      this.prisma.refund.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          order: {
            select: {
              id: true,
              orderNumber: true,
              restaurantId: true,
              totalAmountPaise: true,
              restaurant: { select: { id: true, name: true } },
            },
          },
          payment: {
            select: {
              id: true,
              gatewayPaymentId: true,
              amountPaise: true,
              status: true,
            },
          },
        },
      }),
      this.prisma.refund.count({ where }),
    ]);

    return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
  }
}

