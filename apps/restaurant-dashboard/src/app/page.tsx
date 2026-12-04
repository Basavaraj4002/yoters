'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  MenuApiClient,
  OrderApiClient,
  TableQrApiClient,
  SettlementApiClient,
  RestaurantApiClient,
  Category,
  MenuItem,
  KitchenOrder,
  TableQrInfo,
  RestaurantSettlementRecord,
} from '@/lib/api';
import { Sidebar, RestaurantTab } from '@/components/Sidebar';
import { KdsView } from '@/components/KdsView';
import { MenuItemsView } from '@/components/MenuItemsView';
import { CategoriesView } from '@/components/CategoriesView';
import { TablesQrView } from '@/components/TablesQrView';
import { SettlementsView } from '@/components/SettlementsView';
import { Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';

export default function RestaurantDashboardPage() {
  const router = useRouter();
  const [token, setToken] = useState('');
  const [ownerName, setOwnerName] = useState('Partner');
  const [restaurants, setRestaurants] = useState<Array<{ id: string; name: string; city?: string }>>([]);
  const [restaurantId, setRestaurantId] = useState('');
  const [activeTab, setActiveTab] = useState<RestaurantTab>('KDS');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ msg: string; isError?: boolean } | null>(null);

  const [orders, setOrders] = useState<KitchenOrder[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [tables, setTables] = useState<TableQrInfo[]>([]);
  const [settlements, setSettlements] = useState<RestaurantSettlementRecord[]>([]);

  const notify = useCallback((msg: string, isError = false) => {
    setToast({ msg, isError });
    setTimeout(() => setToast(null), 4000);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const savedToken = localStorage.getItem('yoters_token');
    if (!savedToken) {
      router.replace('/login');
      return;
    }
    setToken(savedToken);
    const savedUser = localStorage.getItem('yoters_user');
    if (savedUser) {
      try {
        const u = JSON.parse(savedUser);
        const name = `${u.profile?.firstName || ''} ${u.profile?.lastName || ''}`.trim() || u.email || 'Partner';
        setOwnerName(name);
      } catch {
        // ignore
      }
    }

    RestaurantApiClient.getMyRestaurants(savedToken)
      .then((list) => {
        setRestaurants(list);
        if (list.length > 0) {
          setRestaurantId(list[0].id);
        } else {
          setLoading(false);
        }
      })
      .catch(() => {
        localStorage.removeItem('yoters_token');
        router.replace('/login');
      });
  }, [router]);

  const loadTabData = useCallback(async () => {
    if (!token || !restaurantId) return;
    setLoading(true);
    try {
      if (activeTab === 'KDS') {
        const data = await OrderApiClient.fetchOrders(restaurantId, undefined, undefined, token);
        setOrders(data);
      } else if (activeTab === 'ITEMS') {
        const [cats, menuItems] = await Promise.all([
          MenuApiClient.fetchCategories(restaurantId, token),
          MenuApiClient.fetchItems(restaurantId, undefined, token),
        ]);
        setCategories(cats);
        setItems(menuItems);
      } else if (activeTab === 'CATEGORIES') {
        setCategories(await MenuApiClient.fetchCategories(restaurantId, token));
      } else if (activeTab === 'TABLES') {
        setTables(await TableQrApiClient.fetchTables(restaurantId, token));
      } else if (activeTab === 'FINANCE') {
        const res = await SettlementApiClient.fetchRestaurantSettlements(restaurantId, undefined, token);
        setSettlements(res.items || []);
      }
    } catch (err: any) {
      notify(err.message || 'Failed to load data', true);
    } finally {
      setLoading(false);
    }
  }, [token, restaurantId, activeTab, notify]);

  useEffect(() => {
    loadTabData();
  }, [loadTabData]);

  const handleLogout = () => {
    localStorage.removeItem('yoters_token');
    localStorage.removeItem('yoters_user');
    router.replace('/login');
  };

  if (!token || (!restaurantId && loading)) {
    return (
      <div className="min-h-screen bg-[#f8fafc] flex items-center justify-center">
        <div className="bg-white px-5 py-4 rounded-xl border border-slate-200 flex items-center gap-3 text-sm font-semibold text-slate-700">
          <Loader2 className="w-4 h-4 animate-spin text-[#ff334b]" />
          Loading YOTERS Kitchen Portal...
        </div>
      </div>
    );
  }

  const pendingOrdersCount = orders.filter((o) => o.status === 'PLACED').length;

  return (
    <div className="min-h-screen flex bg-[#f8fafc]">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        restaurants={restaurants}
        selectedRestaurantId={restaurantId}
        onChangeRestaurant={setRestaurantId}
        pendingOrdersCount={pendingOrdersCount}
        ownerName={ownerName}
        onLogout={handleLogout}
      />

      <main className="flex-1 p-6 md:p-8 max-w-7xl mx-auto w-full">
        {toast && (
          <div
            className={`mb-5 p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
              toast.isError
                ? 'bg-red-50 border-red-200 text-red-700'
                : 'bg-emerald-50 border-emerald-200 text-emerald-700'
            }`}
          >
            {toast.isError ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
            <span>{toast.msg}</span>
          </div>
        )}

        {activeTab === 'KDS' && (
          <KdsView
            restaurantId={restaurantId}
            token={token}
            orders={orders}
            loading={loading}
            onRefresh={loadTabData}
            onNotify={notify}
          />
        )}
        {activeTab === 'ITEMS' && (
          <MenuItemsView
            restaurantId={restaurantId}
            token={token}
            categories={categories}
            items={items}
            onRefresh={loadTabData}
            onNotify={notify}
          />
        )}
        {activeTab === 'CATEGORIES' && (
          <CategoriesView
            restaurantId={restaurantId}
            token={token}
            categories={categories}
            onRefresh={loadTabData}
            onNotify={notify}
          />
        )}
        {activeTab === 'TABLES' && (
          <TablesQrView
            restaurantId={restaurantId}
            token={token}
            tables={tables}
            onRefresh={loadTabData}
            onNotify={notify}
          />
        )}
        {activeTab === 'FINANCE' && <SettlementsView settlements={settlements} />}
      </main>
    </div>
  );
}
