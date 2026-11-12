import {
  UserRole,
  OrderStatus,
  PaymentStatus,
  FulfilmentType,
  PaymentMethod,
} from '@yoters/shared-types';

export interface ApiResponse<T = any> {
  success: boolean;
  statusCode: number;
  data: T;
  message?: string;
  timestamp: string;
  correlationId?: string;
}

export interface ApiErrorResponse {
  success: false;
  statusCode: number;
  errorCode: string;
  message: string;
  errors?: Array<{ field: string; message: string }>;
  timestamp: string;
  path: string;
  correlationId?: string;
}

export interface HealthCheckResponse {
  status: 'ok' | 'degraded' | 'error';
  service: string;
  version: string;
  environment: string;
  timestamp: string;
  uptimeSeconds: number;
  checks: {
    database: { status: 'up' | 'down'; latencyMs?: number };
    memory?: { rssMb: number; heapUsedMb: number };
  };
}

export interface SendOtpRequestDto {
  phone: string;
}

export interface VerifyOtpRequestDto {
  phone: string;
  otp: string;
}

export interface AuthSessionResponseDto {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    phone?: string;
    email?: string;
    role: UserRole;
  };
}

export interface CreateCheckoutRequestDto {
  paymentMethod: PaymentMethod;
  childOrders: Array<{
    restaurantId: string;
    fulfilmentType: FulfilmentType;
    addressId?: string;
    tableId?: string;
  }>;
}

