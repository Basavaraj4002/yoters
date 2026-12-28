import { DietaryType } from '@yoters/shared-types';

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api/v1';

export interface Category {
  id: string;
  name: string;
  description?: string;
  displayOrder: number;
  isActive: boolean;
  _count?: { items: number };
}

export interface MenuItem {
  id: string;
  restaurantId: string;
  categoryId: string;
  name: string;
  description?: string;
  dietaryType: DietaryType;
  basePricePaise: number;
  preparationTimeMinutes: number;
  isAvailable: boolean;
  isActive: boolean;
  category?: { id: string; name: string };
  images?: Array<{ id: string; imageUrl: string }>;
}

export class MenuApiClient {
  private static getHeaders(token?: string) {
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  }

  static async fetchCategories(restaurantId: string, token?: string): Promise<Category[]> {
    const res = await fetch(`${API_BASE_URL}/restaurants/${restaurantId}/menu/categories?includeInactive=true`, {
      headers: this.getHeaders(token),
    });
    const json = await res.json();
    return json.data || [];
  }

  static async createCategory(restaurantId: string, data: { name: string; description?: string }, token?: string): Promise<Category> {
    const res = await fetch(`${API_BASE_URL}/restaurants/${restaurantId}/menu/categories`, {
      method: 'POST',
      headers: this.getHeaders(token),
      body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to create category');
    return json.data;
  }

  static async deleteCategory(restaurantId: string, categoryId: string, token?: string): Promise<void> {
    const res = await fetch(`${API_BASE_URL}/restaurants/${restaurantId}/menu/categories/${categoryId}`, {
      method: 'DELETE',
      headers: this.getHeaders(token),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to delete category');
  }

  static async fetchItems(restaurantId: string, categoryId?: string, token?: string): Promise<MenuItem[]> {
    const url = new URL(`${API_BASE_URL}/restaurants/${restaurantId}/menu/items`);
    url.searchParams.append('includeInactive', 'true');
    if (categoryId) url.searchParams.append('categoryId', categoryId);

    const res = await fetch(url.toString(), {
      headers: this.getHeaders(token),
    });
    const json = await res.json();
    return json.data || [];
  }

  static async createItem(restaurantId: string, data: any, token?: string): Promise<MenuItem> {
    const res = await fetch(`${API_BASE_URL}/restaurants/${restaurantId}/menu/items`, {
      method: 'POST',
      headers: this.getHeaders(token),
      body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to create item');
    return json.data;
  }

  static async updateItem(restaurantId: string, itemId: string, data: any, token?: string): Promise<MenuItem> {
    const res = await fetch(`${API_BASE_URL}/restaurants/${restaurantId}/menu/items/${itemId}`, {
      method: 'PUT',
      headers: this.getHeaders(token),
      body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to update item');
    return json.data;
  }

  static async toggleAvailability(restaurantId: string, itemId: string, isAvailable: boolean, token?: string): Promise<void> {
    const res = await fetch(`${API_BASE_URL}/restaurants/${restaurantId}/menu/items/${itemId}/availability`, {
      method: 'PATCH',
      headers: this.getHeaders(token),
      body: JSON.stringify({ isAvailable }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to toggle availability');
  }

  static async deleteItem(restaurantId: string, itemId: string, token?: string): Promise<void> {
    const res = await fetch(`${API_BASE_URL}/restaurants/${restaurantId}/menu/items/${itemId}`, {
      method: 'DELETE',
      headers: this.getHeaders(token),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to archive item');
  }

  static async uploadImage(restaurantId: string, file: File, token?: string): Promise<{ url: string }> {
    const formData = new FormData();
    formData.append('file', file);

    const res = await fetch(`${API_BASE_URL}/restaurants/${restaurantId}/menu/upload-image`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Image upload failed');
    return json.data;
  }
}

export type OrderStatus =
  | 'PLACED'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'PREPARING'
  | 'READY_FOR_PICKUP'
  | 'SERVED'
  | 'OUT_FOR_DELIVERY'
  | 'FULFILLED'
  | 'CANCELLED_BY_CUSTOMER'
  | 'EXPIRED';

export type FulfilmentType = 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY';

export interface KitchenOrderItem {
  id: string;
  menuItemId: string;
  name?: string;
  itemName?: string;
  quantity: number;
  itemPricePaise?: number;
  unitPricePaise?: number;
  totalPricePaise?: number;
  notes?: string;
}

export interface KitchenOrder {
  id: string;
  orderNumber: string;
  restaurantId: string;
  fulfilmentType: FulfilmentType;
  status: OrderStatus;
  subtotalPaise: number;
  taxPaise: number;
  deliveryFeePaise: number;
  platformFeePaise?: number;
  discountPaise?: number;
  totalAmountPaise: number;
  pickupCode?: string;
  rejectionReason?: string;
  estimatedReadyAt?: string;
  createdAt: string;
  items: KitchenOrderItem[];
  table?: {
    id: string;
    tableNumber: string;
    sectionName?: string;
  };
  user?: {
    id: string;
    phone?: string;
    email?: string;
    profile?: {
      firstName?: string;
      lastName?: string;
    };
  };
  deliveryDetail?: {
    address?: {
      addressLine1: string;
      landmark?: string;
      pinCode: string;
      city: string;
      latitude?: number;
      longitude?: number;
    };
    contactPhone?: string;
    instructions?: string;
    riderName?: string;
    riderPhone?: string;
    dispatchedAt?: string;
    deliveredAt?: string;
  };
  statusEvents?: Array<{
    id: string;
    previousStatus: OrderStatus;
    newStatus: OrderStatus;
    createdAt: string;
    notes?: string;
  }>;
}

export class OrderApiClient {
  private static getHeaders(token?: string) {
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  }

  private static normalizeOrder(order: any): KitchenOrder {
    const items = Array.isArray(order?.items)
      ? order.items.map((item: any) => {
          const qty = Number(item.quantity || 1);
          const unitPrice = Number(
            item.unitPricePaise ??
              item.itemPricePaise ??
              (item.totalPricePaise && qty > 0 ? Math.round(item.totalPricePaise / qty) : 0),
          );
          const lineTotal = Number(item.totalPricePaise ?? unitPrice * qty);
          return {
            ...item,
            name: item.itemName || item.name || 'Item',
            itemName: item.itemName || item.name || 'Item',
            unitPricePaise: unitPrice,
            itemPricePaise: unitPrice,
            totalPricePaise: lineTotal,
          };
        })
      : [];
    return { ...order, items };
  }

  static async fetchOrders(
    restaurantId: string,
    status?: OrderStatus,
    fulfilmentType?: FulfilmentType,
    token?: string,
  ): Promise<KitchenOrder[]> {
    const url = new URL(`${API_BASE_URL}/restaurants/${restaurantId}/orders`);
    if (status) url.searchParams.append('status', status);
    if (fulfilmentType) url.searchParams.append('fulfilmentType', fulfilmentType);

    const res = await fetch(url.toString(), {
      headers: this.getHeaders(token),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch restaurant orders');
    const raw = json.data || json || [];
    return Array.isArray(raw) ? raw.map((o) => this.normalizeOrder(o)) : [];
  }

  static async acceptOrder(
    restaurantId: string,
    orderId: string,
    estimatedReadyMinutes?: number,
    token?: string,
  ): Promise<KitchenOrder> {
    const res = await fetch(`${API_BASE_URL}/restaurants/${restaurantId}/orders/${orderId}/accept`, {
      method: 'POST',
      headers: this.getHeaders(token),
      body: JSON.stringify({ estimatedReadyMinutes }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to accept order');
    return json.data || json;
  }

  static async rejectOrder(
    restaurantId: string,
    orderId: string,
    reason: string,
    token?: string,
  ): Promise<KitchenOrder> {
    const res = await fetch(`${API_BASE_URL}/restaurants/${restaurantId}/orders/${orderId}/reject`, {
      method: 'POST',
      headers: this.getHeaders(token),
      body: JSON.stringify({ reason }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to reject order');
    return json.data || json;
  }

  static async updateStatus(
    restaurantId: string,
    orderId: string,
    status: OrderStatus,
    riderDetails?: { riderName?: string; riderPhone?: string },
    token?: string,
  ): Promise<KitchenOrder> {
    const res = await fetch(`${API_BASE_URL}/restaurants/${restaurantId}/orders/${orderId}/status`, {
      method: 'PATCH',
      headers: this.getHeaders(token),
      body: JSON.stringify({
        status,
        ...(riderDetails?.riderName ? { riderName: riderDetails.riderName } : {}),
        ...(riderDetails?.riderPhone ? { riderPhone: riderDetails.riderPhone } : {}),
      }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to update order status');
    return json.data || json;
  }
}

export class AuthApiClient {
  static async login(email: string, password: string): Promise<{ accessToken: string; user: any }> {
    const res = await fetch(`${API_BASE_URL}/auth/email/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Invalid email or password');
    return json.data || json;
  }
}

export interface OwnerOutletStaff {
  id: string;
  userId: string;
  role: string;
  email: string;
  phone?: string;
  firstName: string;
  lastName: string;
}

export interface OwnerOutletSummary {
  id: string;
  name: string;
  city: string;
  addressLine1: string;
  phone: string;
  email: string;
  status: string;
  isActive: boolean;
  isAcceptingOrders: boolean;
  isDeliveryEnabled: boolean;
  isDineInEnabled: boolean;
  isTakeawayEnabled: boolean;
  labels: string[];
  menuItemsCount: number;
  tablesCount: number;
  totalOrders: number;
  activeOrders: number;
  completedOrders: number;
  totalRevenue: number;
  todayOrders: number;
  todayRevenue: number;
  staff: OwnerOutletStaff[];
}

export interface OwnerOverviewResponse {
  overall: {
    totalOutlets: number;
    openOutlets: number;
    totalOrders: number;
    activeOrders: number;
    completedOrders: number;
    totalRevenue: number;
    todayOrders: number;
    todayRevenue: number;
  };
  outlets: OwnerOutletSummary[];
  recentOrders: Array<{
    id: string;
    orderNumber: string;
    restaurantId: string;
    restaurantName: string;
    status: string;
    fulfilmentType: string;
    totalAmount: number;
    pickupCode?: string;
    customerName: string;
    createdAt: string;
  }>;
}

export class RestaurantApiClient {
  private static getHeaders(token?: string) {
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  }

  static async getOwnerOverview(token?: string): Promise<OwnerOverviewResponse> {
    const res = await fetch(`${API_BASE_URL}/restaurants/owner/overview`, {
      headers: this.getHeaders(token),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch owner overview');
    return json.data || json;
  }

  static async createOwnerOutlet(
    data: {
      name: string;
      addressLine1: string;
      city?: string;
      state?: string;
      postalCode?: string;
      phone?: string;
      email?: string;
      labels?: string[];
      isDeliveryEnabled?: boolean;
      isDineInEnabled?: boolean;
      isTakeawayEnabled?: boolean;
      isAcceptingOrders?: boolean;
      managerEmail?: string;
      managerFirstName?: string;
      managerLastName?: string;
      managerPhone?: string;
      managerPassword?: string;
    },
    token?: string,
  ): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/restaurants/owner/outlets`, {
      method: 'POST',
      headers: this.getHeaders(token),
      body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to create outlet');
    return json.data || json;
  }

  static async deleteOutlet(restaurantId: string, token?: string): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/restaurants/${restaurantId}`, {
      method: 'DELETE',
      headers: this.getHeaders(token),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to delete outlet');
    return json.data || json;
  }

  static async getMyRestaurants(token?: string): Promise<any[]> {
    const res = await fetch(`${API_BASE_URL}/restaurants/my-restaurants`, {
      headers: this.getHeaders(token),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch restaurants');
    return json.data || json || [];
  }

  static async updateOutletSettings(
    restaurantId: string,
    data: {
      isAcceptingOrders?: boolean;
      isDeliveryEnabled?: boolean;
      isDineInEnabled?: boolean;
      isTakeawayEnabled?: boolean;
      labels?: string[];
    },
    token?: string,
  ): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/restaurants/${restaurantId}/profile`, {
      method: 'PUT',
      headers: this.getHeaders(token),
      body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to update outlet settings');
    return json.data || json;
  }

  static async fetchStaff(restaurantId: string, token?: string): Promise<any[]> {
    const res = await fetch(`${API_BASE_URL}/restaurants/${restaurantId}/staff`, {
      headers: this.getHeaders(token),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch outlet staff');
    return json.data || json || [];
  }

  static async addStaff(
    restaurantId: string,
    data: {
      userIdentifier: string;
      role: 'MANAGER' | 'KITCHEN_STAFF' | 'STAFF';
      firstName?: string;
      lastName?: string;
      phone?: string;
      password?: string;
    },
    token?: string,
  ): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/restaurants/${restaurantId}/staff`, {
      method: 'POST',
      headers: this.getHeaders(token),
      body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to create outlet staff');
    return json.data || json;
  }

  static async removeStaff(
    restaurantId: string,
    targetUserId: string,
    token?: string,
  ): Promise<void> {
    const res = await fetch(`${API_BASE_URL}/restaurants/${restaurantId}/staff/${targetUserId}`, {
      method: 'DELETE',
      headers: this.getHeaders(token),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to remove staff member');
  }
}

export interface TableQrInfo {
  id?: string;
  tableId: string;
  tableNumber: string;
  seatingCapacity: number;
  sectionName?: string | null;
  isActive: boolean;
  hasActiveToken: boolean;
  activeTokenHash: string | null;
  generatedAt: string | null;
  activeOrdersCount?: number;
  activeOrderNumbers?: string[];
}

export interface TableAlert {
  id: string;
  restaurantId: string;
  tableId: string;
  tableNumber: string;
  alertType: 'CALL_WAITER' | 'REQUEST_BILL';
  createdAt: string;
  acknowledged: boolean;
}

export class TableQrApiClient {
  private static getHeaders(token?: string) {
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  }

  static async fetchTables(restaurantId: string, token?: string): Promise<TableQrInfo[]> {
    const endpoint = token
      ? `${API_BASE_URL}/restaurants/${restaurantId}/tables/all`
      : `${API_BASE_URL}/restaurants/${restaurantId}/tables`;
    const res = await fetch(endpoint, {
      headers: this.getHeaders(token),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch restaurant tables');
    const rawList: any[] = Array.isArray(json) ? json : json.data || [];
    return rawList.map((t: any) => ({
      ...t,
      id: t.id || t.tableId,
      tableId: t.tableId || t.id,
      hasActiveToken: t.hasActiveToken ?? (Array.isArray(t.qrTokens) && t.qrTokens.length > 0 && !t.qrTokens[0].isRevoked),
      activeTokenHash: t.activeTokenHash ?? (Array.isArray(t.qrTokens) && t.qrTokens.length > 0 && !t.qrTokens[0].isRevoked ? t.qrTokens[0].tokenHash : null),
      generatedAt: t.generatedAt ?? (Array.isArray(t.qrTokens) && t.qrTokens.length > 0 ? t.qrTokens[0].createdAt : null),
    }));
  }

  static async createTable(
    restaurantId: string,
    data: { tableNumber: string; seatingCapacity?: number; sectionName?: string; isActive?: boolean },
    token?: string,
  ): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/restaurants/${restaurantId}/tables`, {
      method: 'POST',
      headers: this.getHeaders(token),
      body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to create table');
    return json.data || json;
  }

  static async updateTable(
    restaurantId: string,
    tableId: string,
    data: { tableNumber?: string; seatingCapacity?: number; sectionName?: string; isActive?: boolean },
    token?: string,
  ): Promise<any> {
    if (!tableId || tableId === 'undefined') {
      throw new Error('Valid table ID is required to update table');
    }
    const res = await fetch(`${API_BASE_URL}/restaurants/${restaurantId}/tables/${tableId}`, {
      method: 'PATCH',
      headers: this.getHeaders(token),
      body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to update table');
    return json.data || json;
  }

  static async updateTableStatus(
    restaurantId: string,
    tableId: string,
    isActive: boolean,
    token?: string,
  ): Promise<any> {
    if (!tableId || tableId === 'undefined') {
      throw new Error('Valid table ID is required to update table status');
    }
    const res = await fetch(`${API_BASE_URL}/restaurants/${restaurantId}/tables/${tableId}/status`, {
      method: 'PATCH',
      headers: this.getHeaders(token),
      body: JSON.stringify({ isActive }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to update table status');
    return json.data || json;
  }

  static async deleteTable(restaurantId: string, tableId: string, token?: string): Promise<any> {
    if (!tableId || tableId === 'undefined') {
      throw new Error('Valid table ID is required to delete table');
    }
    const res = await fetch(`${API_BASE_URL}/restaurants/${restaurantId}/tables/${tableId}`, {
      method: 'DELETE',
      headers: this.getHeaders(token),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to delete table');
    return json.data || json;
  }

  static async fetchTableQrStatus(restaurantId: string, tableId: string, token?: string) {
    if (!tableId || tableId === 'undefined') {
      throw new Error('Valid table ID is required to fetch QR status');
    }
    const res = await fetch(`${API_BASE_URL}/restaurants/${restaurantId}/tables/${tableId}/qr/status`, {
      headers: this.getHeaders(token),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch table QR status');
    return json.data || json;
  }

  static async generateTableQr(restaurantId: string, tableId: string, token?: string) {
    if (!tableId || tableId === 'undefined') {
      throw new Error('Valid table ID is required to generate QR code');
    }
    const res = await fetch(`${API_BASE_URL}/restaurants/${restaurantId}/tables/${tableId}/qr/generate`, {
      method: 'POST',
      headers: this.getHeaders(token),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to generate table QR token');
    return json.data || json;
  }

  static async revokeTableQr(restaurantId: string, tableId: string, token?: string) {
    if (!tableId || tableId === 'undefined') {
      throw new Error('Valid table ID is required to revoke QR tokens');
    }
    const res = await fetch(`${API_BASE_URL}/restaurants/${restaurantId}/tables/${tableId}/qr/revoke`, {
      method: 'POST',
      headers: this.getHeaders(token),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to revoke table QR tokens');
    return json.data || json;
  }

  static async fetchTableAlerts(restaurantId: string, token?: string): Promise<TableAlert[]> {
    const res = await fetch(`${API_BASE_URL}/restaurants/${restaurantId}/table-alerts`, {
      headers: this.getHeaders(token),
    });
    const json = await res.json();
    if (!res.ok) return [];
    return Array.isArray(json) ? json : json.data || [];
  }

  static async acknowledgeTableAlert(restaurantId: string, alertId: string, token?: string) {
    const res = await fetch(`${API_BASE_URL}/restaurants/${restaurantId}/table-alerts/${alertId}/ack`, {
      method: 'PATCH',
      headers: this.getHeaders(token),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to acknowledge table alert');
    return json.data || json;
  }
}

export interface RestaurantSettlementRecord {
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
  status: string;
  policyBlockedReason?: string;
  payoutTransactionRef?: string;
  disbursedAt?: string;
  createdAt: string;
  _count?: { items: number };
}

export class SettlementApiClient {
  private static getHeaders(token?: string) {
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  }

  static async fetchRestaurantSettlements(
    restaurantId: string,
    params?: { status?: string; page?: number; limit?: number },
    token?: string,
  ): Promise<{ items: RestaurantSettlementRecord[]; total: number; totalPages: number }> {
    const url = new URL(`${API_BASE_URL}/restaurants/${restaurantId}/settlements`);
    if (params?.status && params.status !== 'ALL') url.searchParams.append('status', params.status);
    if (params?.page) url.searchParams.append('page', params.page.toString());
    if (params?.limit) url.searchParams.append('limit', params.limit.toString());

    const res = await fetch(url.toString(), {
      headers: this.getHeaders(token),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to fetch settlements');
    return json.data || json;
  }
}



