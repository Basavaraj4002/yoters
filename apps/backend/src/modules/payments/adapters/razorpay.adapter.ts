import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { PrismaService } from '../../database/prisma.service';
import {
  IPaymentGateway,
  CreateGatewayOrderParams,
  GatewayOrderResult,
  VerifySignatureParams,
  CreateGatewayRefundParams,
  GatewayRefundResult,
  GatewayPaymentDetails,
} from '../interfaces/payment-gateway.interface';

@Injectable()
export class RazorpayAdapter implements IPaymentGateway {
  private readonly logger = new Logger(RazorpayAdapter.name);
  private keyId: string;
  private keySecret: string;
  private webhookSecret: string;
  private readonly mockRefundMap = new Map<string, GatewayRefundResult>();

  constructor(
    private readonly configService: ConfigService,
    @Optional() private readonly prisma?: PrismaService,
  ) {
    this.keyId = this.configService.get<string>('razorpay.keyId', 'rzp_test_placeholderKey');
    this.keySecret = this.configService.get<string>('razorpay.keySecret', 'rzp_test_placeholderSecret');
    this.webhookSecret = this.configService.get<string>('razorpay.webhookSecret', 'rzp_test_webhook_secret');
  }

  /**
   * Refreshes Razorpay credentials from the Admin Dashboard settings table,
   * falling back to environment variables when a DB setting is blank/unset.
   */
  async refreshCredentials(): Promise<void> {
    const envKeyId = this.configService.get<string>('razorpay.keyId', 'rzp_test_placeholderKey');
    const envKeySecret = this.configService.get<string>('razorpay.keySecret', 'rzp_test_placeholderSecret');
    const envWebhookSecret = this.configService.get<string>('razorpay.webhookSecret', 'rzp_test_webhook_secret');

    let nextKeyId = envKeyId;
    let nextKeySecret = envKeySecret;
    let nextWebhookSecret = envWebhookSecret;

    if (this.prisma?.setting?.findMany) {
      try {
        const rows = await this.prisma.setting.findMany({
          where: {
            key: { in: ['razorpay.keyId', 'razorpay.keySecret', 'razorpay.webhookSecret'] },
          },
        });
        const map: Record<string, string> = {};
        for (const row of rows) {
          if (row.value && row.value.trim().length > 0) {
            map[row.key] = row.value.trim();
          }
        }
        if (map['razorpay.keyId']) nextKeyId = map['razorpay.keyId'];
        if (map['razorpay.keySecret']) nextKeySecret = map['razorpay.keySecret'];
        if (map['razorpay.webhookSecret']) nextWebhookSecret = map['razorpay.webhookSecret'];
      } catch (err: any) {
        this.logger.debug(`Could not read Razorpay settings from DB, using env fallback: ${err.message}`);
      }
    }

    this.keyId = nextKeyId;
    this.keySecret = nextKeySecret;
    this.webhookSecret = nextWebhookSecret;
  }

  getPublicKeyId(): string {
    return this.keyId;
  }

  private isMockMode(): boolean {
    return (
      !this.keyId ||
      !this.keySecret ||
      this.keyId.includes('placeholder') ||
      this.keySecret.includes('placeholder')
    );
  }

  async createOrder(params: CreateGatewayOrderParams): Promise<GatewayOrderResult> {
    await this.refreshCredentials();
    const isMock = this.isMockMode();

    if (isMock) {
      const mockOrderId = `order_${crypto.randomBytes(8).toString('hex')}`;
      this.logger.log(`[RAZORPAY ADAPTER (DEV)] Generated mock gateway order ${mockOrderId} for checkout ${params.checkoutId}`);
      return {
        gatewayOrderId: mockOrderId,
        amountPaise: params.amountPaise,
        currency: params.currency,
        keyId: this.keyId,
      };
    }

    try {
      const authHeader = Buffer.from(`${this.keyId}:${this.keySecret}`).toString('base64');
      const response = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Basic ${authHeader}`,
        },
        body: JSON.stringify({
          amount: params.amountPaise,
          currency: params.currency,
          receipt: params.checkoutId.slice(0, 40),
          notes: params.notes,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error?.description || 'Razorpay order creation failed');
      }

      return {
        gatewayOrderId: data.id,
        amountPaise: data.amount,
        currency: data.currency,
        keyId: this.keyId,
      };
    } catch (error: any) {
      this.logger.error(`Failed to create Razorpay order: ${error.message}`);
      throw error;
    }
  }

  verifyPaymentSignature(params: VerifySignatureParams): boolean {
    const { gatewayOrderId, gatewayPaymentId, signature } = params;
    if (!gatewayOrderId || !gatewayPaymentId || !signature) {
      return false;
    }

    const payload = `${gatewayOrderId}|${gatewayPaymentId}`;
    const expectedSignature = crypto
      .createHmac('sha256', this.keySecret)
      .update(payload)
      .digest('hex');

    try {
      return crypto.timingSafeEqual(
        Buffer.from(expectedSignature, 'utf8'),
        Buffer.from(signature, 'utf8'),
      );
    } catch {
      return false;
    }
  }

  verifyWebhookSignature(rawBody: string | Buffer, signature: string): boolean {
    if (!rawBody || !signature) {
      return false;
    }

    const bodyBuffer = typeof rawBody === 'string' ? Buffer.from(rawBody, 'utf8') : rawBody;
    const expectedSignature = crypto
      .createHmac('sha256', this.webhookSecret)
      .update(bodyBuffer)
      .digest('hex');

    try {
      return crypto.timingSafeEqual(
        Buffer.from(expectedSignature, 'utf8'),
        Buffer.from(signature, 'utf8'),
      );
    } catch {
      return false;
    }
  }

  async createRefund(params: CreateGatewayRefundParams): Promise<GatewayRefundResult> {
    await this.refreshCredentials();
    const isMock = this.isMockMode();

    if (isMock) {
      // If idempotency key was previously processed in mock mode, return identical refund result
      if (params.idempotencyKey && this.mockRefundMap.has(params.idempotencyKey)) {
        const cached = this.mockRefundMap.get(params.idempotencyKey)!;
        this.logger.log(`[RAZORPAY ADAPTER (DEV)] Idempotent refund hit for key ${params.idempotencyKey}: returning ${cached.gatewayRefundId}`);
        return cached;
      }

      const mockRefundId = `rfnd_${crypto.randomBytes(8).toString('hex')}`;
      this.logger.log(`[RAZORPAY ADAPTER (DEV)] Generated mock refund ${mockRefundId} for payment ${params.gatewayPaymentId} (${params.amountPaise} paise)`);
      const result: GatewayRefundResult = {
        gatewayRefundId: mockRefundId,
        amountPaise: params.amountPaise,
        status: 'PROCESSED',
      };

      if (params.idempotencyKey) {
        this.mockRefundMap.set(params.idempotencyKey, result);
      }
      return result;
    }

    try {
      const authHeader = Buffer.from(`${this.keyId}:${this.keySecret}`).toString('base64');
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Basic ${authHeader}`,
      };

      if (params.idempotencyKey) {
        headers['X-Razorpay-Idempotency-Key'] = params.idempotencyKey;
      }

      const response = await fetch(`https://api.razorpay.com/v1/payments/${params.gatewayPaymentId}/refund`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          amount: params.amountPaise,
          receipt: params.idempotencyKey ? params.idempotencyKey.slice(0, 40) : undefined,
          notes: {
            reason: params.reason || 'Order cancellation / rejection',
            ...params.notes,
          },
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error?.description || 'Razorpay refund initiation failed');
      }

      return {
        gatewayRefundId: data.id,
        amountPaise: data.amount,
        status: data.status === 'processed' ? 'PROCESSED' : 'PENDING',
      };
    } catch (error: any) {
      this.logger.error(`Failed to initiate Razorpay refund: ${error.message}`);
      throw error;
    }
  }

  async fetchPayment(gatewayPaymentId: string): Promise<GatewayPaymentDetails | null> {
    await this.refreshCredentials();
    const isMock = this.isMockMode();

    if (isMock) {
      return {
        gatewayPaymentId,
        gatewayOrderId: `order_mock_${gatewayPaymentId.slice(-8)}`,
        amountPaise: 10000,
        status: 'captured',
        currency: 'INR',
      };
    }

    try {
      const authHeader = Buffer.from(`${this.keyId}:${this.keySecret}`).toString('base64');
      const response = await fetch(`https://api.razorpay.com/v1/payments/${gatewayPaymentId}`, {
        method: 'GET',
        headers: {
          Authorization: `Basic ${authHeader}`,
        },
      });

      if (response.status === 404) {
        return null;
      }

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error?.description || 'Failed to fetch Razorpay payment');
      }

      return {
        gatewayPaymentId: data.id,
        gatewayOrderId: data.order_id,
        amountPaise: data.amount,
        status: data.status,
        currency: data.currency,
      };
    } catch (error: any) {
      this.logger.error(`Error fetching payment ${gatewayPaymentId}: ${error.message}`);
      throw error;
    }
  }

  async fetchOrderPayments(gatewayOrderId: string): Promise<GatewayPaymentDetails[]> {
    await this.refreshCredentials();
    const isMock = this.isMockMode();

    if (isMock) {
      return [
        {
          gatewayPaymentId: `pay_mock_${crypto.randomBytes(6).toString('hex')}`,
          gatewayOrderId,
          amountPaise: 10000,
          status: 'captured',
          currency: 'INR',
        },
      ];
    }

    try {
      const authHeader = Buffer.from(`${this.keyId}:${this.keySecret}`).toString('base64');
      const response = await fetch(`https://api.razorpay.com/v1/orders/${gatewayOrderId}/payments`, {
        method: 'GET',
        headers: {
          Authorization: `Basic ${authHeader}`,
        },
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error?.description || 'Failed to fetch Razorpay order payments');
      }

      const items = Array.isArray(data.items) ? data.items : [];
      return items.map((item: any) => ({
        gatewayPaymentId: item.id,
        gatewayOrderId: item.order_id || gatewayOrderId,
        amountPaise: item.amount,
        status: item.status,
        currency: item.currency,
      }));
    } catch (error: any) {
      this.logger.error(`Error fetching order payments for ${gatewayOrderId}: ${error.message}`);
      throw error;
    }
  }
}

