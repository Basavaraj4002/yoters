export interface CreateGatewayOrderParams {
  checkoutId: string;
  amountPaise: number;
  currency: string;
  notes?: Record<string, string>;
}

export interface GatewayOrderResult {
  gatewayOrderId: string;
  amountPaise: number;
  currency: string;
  keyId: string;
}

export interface VerifySignatureParams {
  gatewayOrderId: string;
  gatewayPaymentId: string;
  signature: string;
}

export interface CreateGatewayRefundParams {
  gatewayPaymentId: string;
  amountPaise: number;
  idempotencyKey?: string;
  reason?: string;
  notes?: Record<string, string>;
}

export interface GatewayRefundResult {
  gatewayRefundId: string;
  amountPaise: number;
  status: 'PENDING' | 'PROCESSED' | 'FAILED';
}

export interface GatewayPaymentDetails {
  gatewayPaymentId: string;
  gatewayOrderId: string;
  amountPaise: number;
  status: 'captured' | 'failed' | 'authorized' | 'created';
  currency: string;
}

export interface IPaymentGateway {
  refreshCredentials?(): Promise<void>;
  getPublicKeyId?(): string;
  createOrder(params: CreateGatewayOrderParams): Promise<GatewayOrderResult>;
  verifyPaymentSignature(params: VerifySignatureParams): boolean;
  verifyWebhookSignature(rawBody: string | Buffer, signature: string): boolean;
  createRefund(params: CreateGatewayRefundParams): Promise<GatewayRefundResult>;
  fetchPayment?(gatewayPaymentId: string): Promise<GatewayPaymentDetails | null>;
  fetchOrderPayments?(gatewayOrderId: string): Promise<GatewayPaymentDetails[]>;
}

export const PAYMENT_GATEWAY_TOKEN = Symbol('IPaymentGateway');

