import axios from 'axios';
import Cookies from 'js-cookie';

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api/v1';

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

api.interceptors.request.use(
  (config) => {
    if (config.url && config.url.startsWith('/v1/')) {
      config.url = config.url.replace(/^\/v1/, '');
    }
    if (typeof window !== 'undefined') {
      const token = Cookies.get('yoters_admin_token') || localStorage.getItem('yoters_admin_token');
      if (token && config.headers) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  },
  (error) => Promise.reject(error),
);

api.interceptors.response.use(
  (response) => {
    if (
      response.data &&
      typeof response.data === 'object' &&
      'data' in response.data &&
      ('success' in response.data || 'statusCode' in response.data)
    ) {
      response.data = response.data.data;
    }
    return response;
  },
  (error) => {
    if (error.response?.status === 401 || error.response?.status === 403) {
      if (typeof window !== 'undefined' && !window.location.pathname.includes('/login')) {
        Cookies.remove('yoters_admin_token');
        Cookies.remove('yoters_admin_user');
        localStorage.removeItem('yoters_admin_token');
        localStorage.removeItem('yoters_admin_user');
      }
    }
    return Promise.reject(error);
  },
);

export type RestaurantStatus = 'PENDING_VERIFICATION' | 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';

export interface AdminRestaurant {
  id: string;
  name: string;
  slug: string;
  phone: string;
  email?: string;
  status: RestaurantStatus;
  isAcceptingOrders: boolean;
  commissionRateBasisPoints: number;
  addressLine1: string;
  city: string;
  pinCode: string;
  createdAt: string;
  owner?: {
    id: string;
    phone?: string;
    email?: string;
    profile?: { firstName?: string; lastName?: string };
  };
  kycDocuments?: Array<{
    id: string;
    documentType: string;
    documentUrl: string;
    verified: boolean;
  }>;
}

export interface AdminCustomer {
  id: string;
  phone?: string;
  email?: string;
  role: string;
  status: string;
  phoneVerified: boolean;
  emailVerified: boolean;
  createdAt: string;
  profile?: {
    firstName?: string;
    lastName?: string;
  };
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  action: string;
  resourceType: string;
  resourceId: string;
  payload?: any;
  ipAddress?: string;
  createdAt: string;
}

export interface FinanceOverview {
  capturedOnlinePayments: { count: number; amountPaise: number };
  cashCollections: { count: number; amountPaise: number };
  processedRefunds: { count: number; amountPaise: number };
  disbursedSettlements: {
    count: number;
    netPayoutPaise: number;
    commissionRevenuePaise: number;
    taxOnCommissionPaise: number;
  };
  pendingSettlements: { count: number; netPayoutPaise: number };
  openReconciliationExceptionsCount: number;
  ledgerAccounts: Array<{
    code: string;
    name: string;
    type: string;
    debitBalancePaise: number;
    creditBalancePaise: number;
  }>;
}

export interface PaymentRecord {
  id: string;
  checkoutId: string;
  amountPaise: number;
  status: string;
  paymentMethod: string;
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  createdAt: string;
  checkout?: {
    checkoutCode: string;
    orders?: Array<{
      id: string;
      orderNumber: string;
      totalAmountPaise: number;
      restaurant?: { name: string };
    }>;
  };
}

export interface CashCollectionRecord {
  id: string;
  orderId: string;
  amountCollectedPaise: number;
  collectedAt: string;
  notes?: string;
  order?: {
    orderNumber: string;
    totalAmountPaise: number;
    restaurant?: { name: string };
  };
  collector?: {
    profile?: { firstName?: string; lastName?: string };
  };
}

export interface RefundRecord {
  id: string;
  paymentId: string;
  orderId?: string;
  amountPaise: number;
  status: string;
  gatewayRefundId?: string;
  reason?: string;
  createdAt: string;
  order?: {
    orderNumber: string;
    restaurant?: { name: string };
  };
}

export interface SettlementRecord {
  id: string;
  settlementReference: string;
  restaurantId: string;
  periodStart: string;
  periodEnd: string;
  grossOrderValuePaise: number;
  platformCommissionPaise: number;
  taxOnCommissionPaise: number;
  cashCollectedPaise: number;
  totalRefundsPaise: number;
  netPayoutPaise: number;
  status: 'DRAFT' | 'APPROVED' | 'DISBURSED' | 'FAILED' | 'BLOCKED_PENDING_POLICY' | 'CANCELLED';
  policyBlockedReason?: string;
  payoutTransactionRef?: string;
  disbursedAt?: string;
  createdAt: string;
  restaurant?: { id: string; name: string };
  _count?: { items: number };
}

export interface ReconciliationExceptionRecord {
  id: string;
  exceptionType: string;
  status: 'OPEN' | 'RESOLVED' | 'IGNORED';
  paymentId?: string;
  checkoutId?: string;
  expectedAmountPaise?: number;
  actualAmountPaise?: number;
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  resolutionNotes?: string;
  createdAt: string;
}

export class AdminApiClient {
  private static getHeaders(token?: string) {
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  }

  static async fetchRestaurants(status?: string, search?: string, token?: string): Promise<AdminRestaurant[]> {
    const url = new URL(`${API_BASE_URL}/admin/restaurants`);
    if (status && status !== 'ALL') url.searchParams.append('status', status);
    if (search) url.searchParams.append('search', search);

    const res = await fetch(url.toString(), {
      headers: this.getHeaders(token),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch restaurants');
    return json.data || json || [];
  }

  static async getRestaurantDetails(restaurantId: string, token?: string): Promise<AdminRestaurant> {
    const res = await fetch(`${API_BASE_URL}/admin/restaurants/${restaurantId}`, {
      headers: this.getHeaders(token),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch restaurant details');
    return json.data || json;
  }

  static async approveRestaurant(
    restaurantId: string,
    data: { commissionRatePercent: number; notes?: string },
    token?: string,
  ): Promise<AdminRestaurant> {
    const res = await fetch(`${API_BASE_URL}/admin/restaurants/${restaurantId}/approve`, {
      method: 'POST',
      headers: this.getHeaders(token),
      body: JSON.stringify({
        commissionRateBasisPoints: Math.round(data.commissionRatePercent * 100),
        notes: data.notes,
      }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to approve restaurant');
    return json.data || json;
  }

  static async suspendRestaurant(
    restaurantId: string,
    data: { reason: string },
    token?: string,
  ): Promise<AdminRestaurant> {
    const res = await fetch(`${API_BASE_URL}/admin/restaurants/${restaurantId}/suspend`, {
      method: 'POST',
      headers: this.getHeaders(token),
      body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to suspend restaurant');
    return json.data || json;
  }

  static async fetchCustomers(search?: string, token?: string): Promise<AdminCustomer[]> {
    const url = new URL(`${API_BASE_URL}/admin/customers`);
    if (search) url.searchParams.append('search', search);

    const res = await fetch(url.toString(), {
      headers: this.getHeaders(token),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch customers');
    return json.data || json || [];
  }

  static async fetchAuditLogs(action?: string, token?: string): Promise<AuditLogEntry[]> {
    const url = new URL(`${API_BASE_URL}/admin/audit-logs`);
    if (action && action !== 'ALL') url.searchParams.append('action', action);

    const res = await fetch(url.toString(), {
      headers: this.getHeaders(token),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch audit logs');
    return json.data || json || [];
  }

  // =========================================================================
  // FINANCIAL OPERATIONS & SETTLEMENTS (Phase 6)
  // =========================================================================

  static async fetchFinancialOverview(token?: string): Promise<FinanceOverview> {
    const res = await fetch(`${API_BASE_URL}/admin/finance/overview`, {
      headers: this.getHeaders(token),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch financial overview');
    return json.data || json;
  }

  static async fetchPayments(
    params?: { status?: string; paymentMethod?: string; page?: number; limit?: number },
    token?: string,
  ): Promise<{ items: PaymentRecord[]; total: number; totalPages: number }> {
    const url = new URL(`${API_BASE_URL}/admin/finance/payments`);
    if (params?.status && params.status !== 'ALL') url.searchParams.append('status', params.status);
    if (params?.paymentMethod && params.paymentMethod !== 'ALL')
      url.searchParams.append('paymentMethod', params.paymentMethod);
    if (params?.page) url.searchParams.append('page', params.page.toString());
    if (params?.limit) url.searchParams.append('limit', params.limit.toString());

    const res = await fetch(url.toString(), { headers: this.getHeaders(token) });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch payments');
    return json.data || json;
  }

  static async fetchCashCollections(
    params?: { restaurantId?: string; page?: number; limit?: number },
    token?: string,
  ): Promise<{ items: CashCollectionRecord[]; total: number; totalPages: number }> {
    const url = new URL(`${API_BASE_URL}/admin/finance/cash-collections`);
    if (params?.restaurantId) url.searchParams.append('restaurantId', params.restaurantId);
    if (params?.page) url.searchParams.append('page', params.page.toString());
    if (params?.limit) url.searchParams.append('limit', params.limit.toString());

    const res = await fetch(url.toString(), { headers: this.getHeaders(token) });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch cash collections');
    return json.data || json;
  }

  static async fetchRefunds(
    params?: { status?: string; page?: number; limit?: number },
    token?: string,
  ): Promise<{ items: RefundRecord[]; total: number; totalPages: number }> {
    const url = new URL(`${API_BASE_URL}/admin/finance/refunds`);
    if (params?.status && params.status !== 'ALL') url.searchParams.append('status', params.status);
    if (params?.page) url.searchParams.append('page', params.page.toString());
    if (params?.limit) url.searchParams.append('limit', params.limit.toString());

    const res = await fetch(url.toString(), { headers: this.getHeaders(token) });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch refunds');
    return json.data || json;
  }

  static async overrideRefund(
    data: { orderId: string; amountPaise: number; reason: string },
    token?: string,
  ): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/admin/refunds/override`, {
      method: 'POST',
      headers: this.getHeaders(token),
      body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to execute refund override');
    return json.data || json;
  }

  static async fetchSettlements(
    params?: { restaurantId?: string; status?: string; page?: number; limit?: number },
    token?: string,
  ): Promise<{ items: SettlementRecord[]; total: number; totalPages: number }> {
    const url = new URL(`${API_BASE_URL}/settlements`);
    if (params?.restaurantId) url.searchParams.append('restaurantId', params.restaurantId);
    if (params?.status && params.status !== 'ALL') url.searchParams.append('status', params.status);
    if (params?.page) url.searchParams.append('page', params.page.toString());
    if (params?.limit) url.searchParams.append('limit', params.limit.toString());

    const res = await fetch(url.toString(), { headers: this.getHeaders(token) });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch settlements');
    return json.data || json;
  }

  static async generateSettlementBatch(
    data: { periodStart: string; periodEnd: string; restaurantId?: string },
    token?: string,
  ): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/settlements/generate-batch`, {
      method: 'POST',
      headers: this.getHeaders(token),
      body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to generate settlement batch');
    return json.data || json;
  }

  static async approveSettlement(settlementId: string, token?: string): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/settlements/${settlementId}/approve`, {
      method: 'POST',
      headers: this.getHeaders(token),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to approve settlement');
    return json.data || json;
  }

  static async disburseSettlement(
    settlementId: string,
    data: { payoutTransactionRef: string; notes?: string },
    token?: string,
  ): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/settlements/${settlementId}/disburse`, {
      method: 'POST',
      headers: this.getHeaders(token),
      body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to disburse settlement');
    return json.data || json;
  }

  static async cancelSettlement(
    settlementId: string,
    data: { reason: string },
    token?: string,
  ): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/settlements/${settlementId}/cancel`, {
      method: 'POST',
      headers: this.getHeaders(token),
      body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to cancel settlement');
    return json.data || json;
  }

  static async fetchReconciliationExceptions(
    status?: string,
    token?: string,
  ): Promise<ReconciliationExceptionRecord[]> {
    const url = new URL(`${API_BASE_URL}/admin/finance/reconciliation-exceptions`);
    if (status && status !== 'ALL') url.searchParams.append('status', status);

    const res = await fetch(url.toString(), { headers: this.getHeaders(token) });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch reconciliation exceptions');
    return json.data || json || [];
  }

  static async resolveReconciliationException(
    id: string,
    data: { resolutionNotes: string },
    token?: string,
  ): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/admin/finance/reconciliation-exceptions/${id}/resolve`, {
      method: 'POST',
      headers: this.getHeaders(token),
      body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to resolve reconciliation exception');
    return json.data || json;
  }

  static async fetchPaymentSettings(token?: string): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/admin/finance/payment-settings`, {
      headers: this.getHeaders(token),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to load payment settings');
    return json.data || json;
  }

  static async updatePaymentSettings(
    data: {
      enabled?: boolean;
      mode?: 'TEST' | 'LIVE';
      merchantName?: string;
      keyId?: string;
      clientKey?: string;
      keySecret?: string;
      webhookSecret?: string;
    },
    token?: string,
  ): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/admin/finance/payment-settings`, {
      method: 'PUT',
      headers: this.getHeaders(token),
      body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to update payment settings');
    return json.data || json;
  }

  static async fetchPlatformFees(token?: string): Promise<{
    platformFeePaise: number;
    gstRateBps: number;
    defaultDeliveryFeePaise: number;
    overrideDeliveryFee?: boolean;
    defaultCommissionPercent: number;
  }> {
    const res = await fetch(`${API_BASE_URL}/admin/finance/platform-fees`, {
      headers: this.getHeaders(token),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to load platform fee settings');
    return json.data || json;
  }

  static async updatePlatformFees(
    data: {
      platformFeePaise?: number;
      gstRateBps?: number;
      defaultDeliveryFeePaise?: number;
      overrideDeliveryFee?: boolean;
      defaultCommissionPercent?: number;
    },
    token?: string,
  ): Promise<{
    platformFeePaise: number;
    gstRateBps: number;
    defaultDeliveryFeePaise: number;
    overrideDeliveryFee?: boolean;
    defaultCommissionPercent: number;
  }> {
    const res = await fetch(`${API_BASE_URL}/admin/finance/platform-fees`, {
      method: 'PUT',
      headers: this.getHeaders(token),
      body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to update platform fee settings');
    return json.data || json;
  }
}

export class AdminAuthApiClient {
  static async login(email: string, password: string): Promise<{ accessToken: string; user: any }> {
    const res = await fetch(`${API_BASE_URL}/auth/email/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Invalid administrator credentials');
    return json.data || json;
  }
}

