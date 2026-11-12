export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api/v1';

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

