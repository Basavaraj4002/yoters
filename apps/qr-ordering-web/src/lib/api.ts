import { DietaryType } from '@yoters/shared-types';

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api/v1';

export interface QrCategory {
  id: string;
  name: string;
  description?: string;
  displayOrder: number;
}

export interface QrMenuItem {
  id: string;
  restaurantId: string;
  categoryId: string;
  name: string;
  description?: string;
  dietaryType: DietaryType;
  basePricePaise: number;
  preparationTimeMinutes: number;
  isAvailable: boolean;
  category?: { id: string; name: string };
  images?: Array<{ id: string; imageUrl: string }>;
}

export interface QrRestaurantInfo {
  id: string;
  name: string;
  slug: string;
  phone: string;
  addressLine1: string;
  city: string;
  isAcceptingOrders: boolean;
}

export class QrApiClient {
  static async fetchRestaurant(restaurantId: string): Promise<QrRestaurantInfo> {
    const res = await fetch(`${API_BASE_URL}/restaurants/${restaurantId}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Restaurant not found or inactive');
    return json.data || json;
  }

  static async validateQrToken(token: string): Promise<{
    valid: boolean;
    restaurantId: string;
    restaurantName: string;
    tableId: string;
    tableNumber: string;
    seatingCapacity: number;
  }> {
    const res = await fetch(`${API_BASE_URL}/qr/validate?token=${encodeURIComponent(token)}`);
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.message || 'Invalid, expired, or tampered Table QR Code');
    }
    return json.data || json;
  }

  static async fetchCategories(restaurantId: string): Promise<QrCategory[]> {
    const res = await fetch(`${API_BASE_URL}/restaurants/${restaurantId}/menu/categories`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to load menu categories');
    return json.data || json || [];
  }

  static async fetchItems(restaurantId: string, categoryId?: string): Promise<QrMenuItem[]> {
    const url = new URL(`${API_BASE_URL}/restaurants/${restaurantId}/menu/items`);
    if (categoryId) url.searchParams.append('categoryId', categoryId);

    const res = await fetch(url.toString());
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to load menu items');
    return json.data || json || [];
  }

  static async submitDineInCheckout(data: {
    restaurantId: string;
    tableId?: string;
    tableNumber: string;
    qrToken: string;
    items: Array<{ menuItemId: string; quantity: number }>;
    paymentMethod: 'ONLINE_RAZORPAY' | 'CASH';
    customerName: string;
    customerPhone: string;
    jwtToken?: string;
  }): Promise<{ checkoutId: string; orders: any[] }> {
    const res = await fetch(`${API_BASE_URL}/checkout/create`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(data.jwtToken ? { Authorization: `Bearer ${data.jwtToken}` } : {}),
      },
      body: JSON.stringify({
        channel: 'QR_WEB',
        paymentMethod: data.paymentMethod,
        childOrders: [
          {
            restaurantId: data.restaurantId,
            fulfilmentType: 'DINE_IN',
            tableId: data.tableId,
            qrToken: data.qrToken,
            items: data.items,
          },
        ],
      }),
    });

    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to place dine-in order');
    return json.data || json;
  }

  static async validateCart(
    restaurantId: string,
    tableId: string | undefined,
    items: Array<{ menuItemId: string; quantity: number }>,
    token?: string,
  ): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/cart/validate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        childOrders: [
          {
            restaurantId,
            fulfilmentType: 'DINE_IN',
            tableId,
            items,
          },
        ],
      }),
    });
    const json = await res.json();
    return json.data || json;
  }

  static async sendPhoneOtp(phone: string): Promise<{ message: string }> {
    const res = await fetch(`${API_BASE_URL}/auth/phone/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to send OTP');
    return json.data || json;
  }

  static async verifyPhoneOtp(phone: string, otp: string): Promise<{ accessToken: string; user: any }> {
    const res = await fetch(`${API_BASE_URL}/auth/phone/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, otp }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Invalid verification code');
    return json.data || json;
  }

  static async trackOrderPublic(orderNumber: string): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/orders/public/track/${encodeURIComponent(orderNumber)}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Failed to track order');
    return json.data || json;
  }
}

