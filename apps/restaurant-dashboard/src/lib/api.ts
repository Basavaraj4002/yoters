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

