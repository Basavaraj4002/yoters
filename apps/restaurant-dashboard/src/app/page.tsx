'use client';

import React, { useState, useEffect } from 'react';
import { DietaryType } from '@yoters/shared-types';
import {
  MenuApiClient,
  OrderApiClient,
  TableQrApiClient,
  TableQrInfo,
  Category,
  MenuItem,
  KitchenOrder,
  OrderStatus,
  FulfilmentType,
  SettlementApiClient,
  RestaurantSettlementRecord,
} from '../lib/api';

export default function RestaurantDashboard() {
  const [restaurantId, setRestaurantId] = useState<string>('c1a2b3d4-0000-0000-0000-000000000001');
  const [token, setToken] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'KDS' | 'ITEMS' | 'CATEGORIES' | 'TABLES' | 'FINANCE'>('KDS');
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Settlements / Finance State
  const [settlements, setSettlements] = useState<RestaurantSettlementRecord[]>([]);

  // KDS State
  const [orders, setOrders] = useState<KitchenOrder[]>([]);
  const [kdsStatusFilter, setKdsStatusFilter] = useState<'ALL' | OrderStatus>('ALL');
  const [kdsFulfilmentFilter, setKdsFulfilmentFilter] = useState<'ALL' | FulfilmentType>('ALL');
  const [rejectionModalOrder, setRejectionModalOrder] = useState<KitchenOrder | null>(null);
  const [rejectionReason, setRejectionReason] = useState<string>('');
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // Delivery Rider Assignment Modal
  const [riderModalOrder, setRiderModalOrder] = useState<KitchenOrder | null>(null);
  const [riderName, setRiderName] = useState<string>('');
  const [riderPhone, setRiderPhone] = useState<string>('');

  // Tables & QR State
  const [tables, setTables] = useState<TableQrInfo[]>([]);
  const [selectedTableQrDetails, setSelectedTableQrDetails] = useState<any | null>(null);
  const [generatedQrDisplay, setGeneratedQrDisplay] = useState<{ tableNumber: string; token: string } | null>(null);
  const [showAddTableModal, setShowAddTableModal] = useState<boolean>(false);
  const [editingTable, setEditingTable] = useState<TableQrInfo | null>(null);
  const [tableForm, setTableForm] = useState({
    tableNumber: '',
    seatingCapacity: 4,
    sectionName: '',
    isActive: true,
  });

  // Menu Management State
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [availabilityFilter, setAvailabilityFilter] = useState<'ALL' | 'AVAILABLE' | '86ED'>('ALL');

  // Modal States
  const [showAddItemModal, setShowAddItemModal] = useState<boolean>(false);
  const [showAddCategoryModal, setShowAddCategoryModal] = useState<boolean>(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);

  // Form State: Add/Edit Item
  const [itemForm, setItemForm] = useState({
    name: '',
    description: '',
    categoryId: '',
    dietaryType: DietaryType.VEG,
    priceRupees: 140,
    preparationTimeMinutes: 15,
    imageUrl: '',
  });

  // Form State: Add Category
  const [categoryForm, setCategoryForm] = useState({
    name: '',
    description: '',
  });

  useEffect(() => {
    // Check localStorage for saved credentials
    if (typeof window !== 'undefined') {
      const savedToken = localStorage.getItem('yoters_token');
      if (savedToken) setToken(savedToken);

      const params = new URLSearchParams(window.location.search);
      const tab = params.get('tab');
      if (tab === 'TABLES' || tab === 'ITEMS' || tab === 'CATEGORIES' || tab === 'KDS' || tab === 'FINANCE') {
        setActiveTab(tab as any);
      }
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'KDS') {
      loadOrders();
    } else if (activeTab === 'TABLES') {
      loadTables();
    } else if (activeTab === 'FINANCE') {
      loadSettlements();
    } else {
      loadMenuData();
    }
  }, [restaurantId, token, activeTab, kdsStatusFilter, kdsFulfilmentFilter]);

  const loadSettlements = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await SettlementApiClient.fetchRestaurantSettlements(
        restaurantId,
        undefined,
        token || undefined,
      );
      setSettlements(res.items || []);
    } catch (err: any) {
      setErrorMsg(`Failed to load settlement statements: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Load Dine-In Tables
  const loadTables = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await TableQrApiClient.fetchTables(restaurantId, token || undefined);
      setTables(data);
    } catch (err: any) {
      setErrorMsg(`Failed to load tables: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateQr = async (tableId: string, tableNumber: string) => {
    setErrorMsg(null);
    try {
      const res = await TableQrApiClient.generateTableQr(restaurantId, tableId, token || undefined);
      setGeneratedQrDisplay({ tableNumber, token: res.token });
      setSuccessMsg(`Generated replacement QR token for Table ${tableNumber}. Previous tokens invalidated.`);
      loadTables();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setErrorMsg(`Failed to generate QR: ${err.message}`);
    }
  };

  const handleRevokeQr = async (tableId: string, tableNumber: string) => {
    if (!confirm(`Are you sure you want to revoke all active QR tokens for Table ${tableNumber}? Customers currently scanning will be blocked.`)) {
      return;
    }
    setErrorMsg(null);
    try {
      await TableQrApiClient.revokeTableQr(restaurantId, tableId, token || undefined);
      setSuccessMsg(`Revoked QR tokens for Table ${tableNumber}.`);
      loadTables();
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err: any) {
      setErrorMsg(`Failed to revoke QR: ${err.message}`);
    }
  };

  const handleInspectQr = async (tableId: string) => {
    setErrorMsg(null);
    try {
      const details = await TableQrApiClient.fetchTableQrStatus(restaurantId, tableId, token || undefined);
      setSelectedTableQrDetails(details);
    } catch (err: any) {
      setErrorMsg(`Failed to fetch QR details: ${err.message}`);
    }
  };

  // Load Kitchen Display System Orders
  const loadOrders = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const filter = kdsStatusFilter === 'ALL' ? undefined : kdsStatusFilter;
      const fulfilment = kdsFulfilmentFilter === 'ALL' ? undefined : kdsFulfilmentFilter;
      const orderList = await OrderApiClient.fetchOrders(restaurantId, filter, fulfilment, token || undefined);
      setOrders(orderList);
    } catch (err: any) {
      setErrorMsg(`Failed to load kitchen orders: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Table Management Actions (Phase 7)
  const handleCreateTable = async () => {
    if (!tableForm.tableNumber.trim()) {
      setErrorMsg('Table number is required');
      return;
    }
    setErrorMsg(null);
    try {
      await TableQrApiClient.createTable(
        restaurantId,
        {
          tableNumber: tableForm.tableNumber.trim(),
          seatingCapacity: Number(tableForm.seatingCapacity) || 4,
          sectionName: tableForm.sectionName.trim() || undefined,
          isActive: tableForm.isActive,
        },
        token || undefined,
      );
      setShowAddTableModal(false);
      setTableForm({ tableNumber: '', seatingCapacity: 4, sectionName: '', isActive: true });
      setSuccessMsg('Table created successfully');
      loadTables();
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err: any) {
      setErrorMsg(`Failed to create table: ${err.message}`);
    }
  };

  const handleUpdateTable = async () => {
    if (!editingTable) return;
    setErrorMsg(null);
    try {
      await TableQrApiClient.updateTable(
        restaurantId,
        editingTable.tableId,
        {
          tableNumber: tableForm.tableNumber.trim() || undefined,
          seatingCapacity: Number(tableForm.seatingCapacity) || undefined,
          sectionName: tableForm.sectionName.trim() || undefined,
          isActive: tableForm.isActive,
        },
        token || undefined,
      );
      setEditingTable(null);
      setTableForm({ tableNumber: '', seatingCapacity: 4, sectionName: '', isActive: true });
      setSuccessMsg(`Table ${editingTable.tableNumber} updated successfully`);
      loadTables();
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err: any) {
      setErrorMsg(`Failed to update table: ${err.message}`);
    }
  };

  const handleToggleTableStatus = async (table: TableQrInfo) => {
    setErrorMsg(null);
    try {
      const updatedStatus = !table.isActive;
      await TableQrApiClient.updateTableStatus(
        restaurantId,
        table.tableId,
        updatedStatus,
        token || undefined,
      );
      setSuccessMsg(`Table ${table.tableNumber} marked ${updatedStatus ? 'active' : 'inactive'}`);
      loadTables();
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err: any) {
      setErrorMsg(`Failed to update table status: ${err.message}`);
    }
  };

  const handleDeleteTable = async (table: TableQrInfo) => {
    if (!confirm(`Are you sure you want to delete Table ${table.tableNumber}? Active orders may be linked.`)) {
      return;
    }
    setErrorMsg(null);
    try {
      await TableQrApiClient.deleteTable(restaurantId, table.tableId, token || undefined);
      setSuccessMsg(`Table ${table.tableNumber} deleted`);
      loadTables();
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err: any) {
      setErrorMsg(`Failed to delete table: ${err.message}`);
    }
  };

  const handleDispatchDelivery = async () => {
    if (!riderModalOrder) return;
    await handleUpdateOrderStatus(riderModalOrder.id, 'OUT_FOR_DELIVERY', {
      riderName: riderName.trim() || undefined,
      riderPhone: riderPhone.trim() || undefined,
    });
    setRiderModalOrder(null);
    setRiderName('');
    setRiderPhone('');
  };

  // Load Menu Categories and Items
  const loadMenuData = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [cats, menuItems] = await Promise.all([
        MenuApiClient.fetchCategories(restaurantId, token || undefined),
        MenuApiClient.fetchItems(restaurantId, undefined, token || undefined),
      ]);
      setCategories(cats);
      setItems(menuItems);
      if (cats.length > 0 && !itemForm.categoryId) {
        setItemForm((prev) => ({ ...prev, categoryId: cats[0].id }));
      }
    } catch (err: any) {
      setErrorMsg(`Failed to load menu data: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  // KDS Action: Accept Order
  const handleAcceptOrder = async (orderId: string, prepMinutes: number = 20) => {
    setActionLoadingId(orderId);
    setErrorMsg(null);
    try {
      const updated = await OrderApiClient.acceptOrder(restaurantId, orderId, prepMinutes, token || undefined);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
      setSuccessMsg(`Order ${updated.orderNumber} accepted (${prepMinutes}m prep target)`);
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err: any) {
      setErrorMsg(`Cannot accept order: ${err.message}`);
    } finally {
      setActionLoadingId(null);
    }
  };

  // KDS Action: Reject Order
  const handleRejectOrder = async () => {
    if (!rejectionModalOrder || !rejectionReason.trim()) return;
    setActionLoadingId(rejectionModalOrder.id);
    setErrorMsg(null);
    try {
      const updated = await OrderApiClient.rejectOrder(
        restaurantId,
        rejectionModalOrder.id,
        rejectionReason.trim(),
        token || undefined,
      );
      setOrders((prev) => prev.map((o) => (o.id === rejectionModalOrder.id ? updated : o)));
      setRejectionModalOrder(null);
      setRejectionReason('');
      setSuccessMsg(`Order ${updated.orderNumber} rejected`);
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err: any) {
      setErrorMsg(`Cannot reject order: ${err.message}`);
    } finally {
      setActionLoadingId(null);
    }
  };

  // KDS Action: Advance Lifecycle Status
  const handleUpdateOrderStatus = async (
    orderId: string,
    nextStatus: OrderStatus,
    riderDetails?: { riderName?: string; riderPhone?: string },
  ) => {
    setActionLoadingId(orderId);
    setErrorMsg(null);
    try {
      const updated = await OrderApiClient.updateStatus(
        restaurantId,
        orderId,
        nextStatus,
        riderDetails,
        token || undefined,
      );
      setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
      setSuccessMsg(`Order ${updated.orderNumber} transitioned to ${nextStatus}`);
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err: any) {
      setErrorMsg(`Cannot update status: ${err.message}`);
    } finally {
      setActionLoadingId(null);
    }
  };

  // Menu Action: Toggle Availability
  const handleToggleAvailability = async (item: MenuItem) => {
    const updatedState = !item.isAvailable;
    setItems((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, isAvailable: updatedState } : i)),
    );

    try {
      await MenuApiClient.toggleAvailability(restaurantId, item.id, updatedState, token || undefined);
      setSuccessMsg(`"${item.name}" marked ${updatedState ? 'Available' : '86-ed (Sold Out)'}`);
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err: any) {
      // Revert on failure
      setItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, isAvailable: !updatedState } : i)),
      );
      setErrorMsg(`Failed to toggle availability: ${err.message}`);
    }
  };

  // Menu Action: Create Category
  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryForm.name.trim()) return;

    try {
      const newCat = await MenuApiClient.createCategory(restaurantId, categoryForm, token || undefined);
      setCategories((prev) => [...prev, newCat]);
      setCategoryForm({ name: '', description: '' });
      setShowAddCategoryModal(false);
      setSuccessMsg('Category created successfully!');
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err: any) {
      setErrorMsg(`Failed to create category: ${err.message}`);
    }
  };

  // Menu Action: Save Item
  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const basePricePaise = Math.round(Number(itemForm.priceRupees) * 100);

    if (basePricePaise < 0) {
      alert('Price cannot be negative');
      return;
    }

    try {
      if (editingItem) {
        const updated = await MenuApiClient.updateItem(
          restaurantId,
          editingItem.id,
          {
            name: itemForm.name,
            description: itemForm.description,
            categoryId: itemForm.categoryId,
            dietaryType: itemForm.dietaryType,
            basePricePaise,
            preparationTimeMinutes: Number(itemForm.preparationTimeMinutes),
          },
          token || undefined,
        );

        setItems((prev) => prev.map((i) => (i.id === editingItem.id ? updated : i)));
        setEditingItem(null);
        setSuccessMsg('Item updated successfully!');
      } else {
        const created = await MenuApiClient.createItem(
          restaurantId,
          {
            name: itemForm.name,
            description: itemForm.description,
            categoryId: itemForm.categoryId,
            dietaryType: itemForm.dietaryType,
            basePricePaise,
            preparationTimeMinutes: Number(itemForm.preparationTimeMinutes),
            imageUrls: itemForm.imageUrl ? [itemForm.imageUrl] : [],
          },
          token || undefined,
        );

        setItems((prev) => [created, ...prev]);
        setShowAddItemModal(false);
        setSuccessMsg('New menu item added!');
      }

      setItemForm({
        name: '',
        description: '',
        categoryId: categories[0]?.id || '',
        dietaryType: DietaryType.VEG,
        priceRupees: 140,
        preparationTimeMinutes: 15,
        imageUrl: '',
      });
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err: any) {
      setErrorMsg(`Error saving item: ${err.message}`);
    }
  };

  // Filtered menu items
  const filteredItems = items.filter((item) => {
    const matchesCategory = selectedCategory === 'ALL' || item.categoryId === selectedCategory;
    const matchesSearch =
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.description && item.description.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesAvailability =
      availabilityFilter === 'ALL'
        ? true
        : availabilityFilter === 'AVAILABLE'
        ? item.isAvailable
        : !item.isAvailable;
    return matchesCategory && matchesSearch && matchesAvailability;
  });

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f8fafc', fontFamily: 'Inter, system-ui, sans-serif' }}>
      {/* Top Header */}
      <header
        style={{
          backgroundColor: '#0f172a',
          color: '#ffffff',
          padding: '1rem 2rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div
            style={{
              backgroundColor: '#ea580c',
              color: '#ffffff',
              padding: '0.4rem 0.8rem',
              borderRadius: '6px',
              fontWeight: 800,
              fontSize: '1.1rem',
            }}
          >
            YOTERS
          </div>
          <div>
            <h1 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0 }}>Restaurant Operations Portal</h1>
            <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
              Tenant ID: <code style={{ color: '#fdba74' }}>{restaurantId}</code>
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
          <button
            onClick={() => (activeTab === 'KDS' ? loadOrders() : loadMenuData())}
            style={{
              backgroundColor: '#1e293b',
              border: '1px solid #334155',
              color: '#cbd5e1',
              padding: '0.5rem 1rem',
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: '0.85rem',
            }}
          >
            🔄 Refresh
          </button>
          <a
            href="/login"
            style={{
              color: '#f97316',
              textDecoration: 'none',
              fontSize: '0.85rem',
              fontWeight: 600,
            }}
          >
            {token ? 'Switch Staff Account' : 'Staff Sign In'}
          </a>
        </div>
      </header>

      {/* Main Container */}
      <div style={{ maxWidth: '1400px', margin: '0 auto', padding: '1.5rem 2rem' }}>
        {/* Navigation Tabs */}
        <div style={{ display: 'flex', gap: '0.5rem', borderBottom: '2px solid #e2e8f0', marginBottom: '1.5rem' }}>
          <button
            onClick={() => setActiveTab('KDS')}
            style={{
              padding: '0.75rem 1.5rem',
              fontWeight: 600,
              fontSize: '1rem',
              border: 'none',
              backgroundColor: 'transparent',
              borderBottom: activeTab === 'KDS' ? '3px solid #ea580c' : '3px solid transparent',
              color: activeTab === 'KDS' ? '#ea580c' : '#64748b',
              cursor: 'pointer',
            }}
          >
            🍳 Kitchen Display (KDS)
          </button>
          <button
            onClick={() => setActiveTab('ITEMS')}
            style={{
              padding: '0.75rem 1.5rem',
              fontWeight: 600,
              fontSize: '1rem',
              border: 'none',
              backgroundColor: 'transparent',
              borderBottom: activeTab === 'ITEMS' ? '3px solid #ea580c' : '3px solid transparent',
              color: activeTab === 'ITEMS' ? '#ea580c' : '#64748b',
              cursor: 'pointer',
            }}
          >
            📋 Menu Items ({items.length})
          </button>
          <button
            onClick={() => setActiveTab('CATEGORIES')}
            style={{
              padding: '0.75rem 1.5rem',
              fontWeight: 600,
              fontSize: '1rem',
              border: 'none',
              backgroundColor: 'transparent',
              borderBottom: activeTab === 'CATEGORIES' ? '3px solid #ea580c' : '3px solid transparent',
              color: activeTab === 'CATEGORIES' ? '#ea580c' : '#64748b',
              cursor: 'pointer',
            }}
          >
            📑 Categories ({categories.length})
          </button>
          <button
            onClick={() => setActiveTab('TABLES')}
            style={{
              padding: '0.75rem 1.5rem',
              fontWeight: 600,
              fontSize: '1rem',
              border: 'none',
              backgroundColor: 'transparent',
              borderBottom: activeTab === 'TABLES' ? '3px solid #ea580c' : '3px solid transparent',
              color: activeTab === 'TABLES' ? '#ea580c' : '#64748b',
              cursor: 'pointer',
            }}
          >
            🪑 Tables & QR ({tables.length})
          </button>
          <button
            onClick={() => setActiveTab('FINANCE')}
            style={{
              padding: '0.75rem 1.5rem',
              fontWeight: 600,
              fontSize: '1rem',
              border: 'none',
              backgroundColor: 'transparent',
              borderBottom: activeTab === 'FINANCE' ? '3px solid #ea580c' : '3px solid transparent',
              color: activeTab === 'FINANCE' ? '#ea580c' : '#64748b',
              cursor: 'pointer',
            }}
          >
            💰 Payouts & Settlements ({settlements.length})
          </button>
        </div>

        {/* Global Notifications */}
        {errorMsg && (
          <div
            style={{
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#991b1b',
              padding: '0.75rem 1rem',
              borderRadius: '8px',
              marginBottom: '1rem',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span>⚠️ {errorMsg}</span>
            <button
              onClick={() => (activeTab === 'KDS' ? loadOrders() : loadMenuData())}
              style={{
                backgroundColor: '#991b1b',
                color: '#fff',
                border: 'none',
                padding: '0.25rem 0.75rem',
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '0.8rem',
              }}
            >
              Retry
            </button>
          </div>
        )}

        {successMsg && (
          <div
            style={{
              backgroundColor: '#f0fdf4',
              border: '1px solid #bbf7d0',
              color: '#166534',
              padding: '0.75rem 1rem',
              borderRadius: '8px',
              marginBottom: '1rem',
            }}
          >
            ✅ {successMsg}
          </div>
        )}

        {/* TAB 1: KITCHEN DISPLAY SYSTEM */}
        {activeTab === 'KDS' && (
          <div>
            {/* Filter Pills */}
            <div
              style={{
                display: 'flex',
                gap: '0.5rem',
                flexWrap: 'wrap',
                marginBottom: '1rem',
                alignItems: 'center',
              }}
            >
              <span style={{ fontSize: '0.875rem', fontWeight: 600, color: '#475569' }}>Status:</span>
              {(['ALL', 'PLACED', 'ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'SERVED', 'FULFILLED', 'REJECTED'] as const).map(
                (status) => (
                  <button
                    key={status}
                    onClick={() => setKdsStatusFilter(status)}
                    style={{
                      padding: '0.4rem 0.8rem',
                      borderRadius: '20px',
                      border: '1px solid',
                      borderColor: kdsStatusFilter === status ? '#ea580c' : '#cbd5e1',
                      backgroundColor: kdsStatusFilter === status ? '#ea580c' : '#ffffff',
                      color: kdsStatusFilter === status ? '#ffffff' : '#334155',
                      fontSize: '0.8125rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {status.replace(/_/g, ' ')}
                  </button>
                ),
              )}
            </div>

            {/* Fulfilment Filter Pills (Phase 7) */}
            <div
              style={{
                display: 'flex',
                gap: '0.5rem',
                flexWrap: 'wrap',
                marginBottom: '1.5rem',
                alignItems: 'center',
              }}
            >
              <span style={{ fontSize: '0.875rem', fontWeight: 600, color: '#475569' }}>Fulfilment:</span>
              {(['ALL', 'DINE_IN', 'TAKEAWAY', 'DELIVERY'] as const).map(
                (fType) => (
                  <button
                    key={fType}
                    onClick={() => setKdsFulfilmentFilter(fType)}
                    style={{
                      padding: '0.4rem 0.8rem',
                      borderRadius: '20px',
                      border: '1px solid',
                      borderColor: kdsFulfilmentFilter === fType ? '#2563eb' : '#cbd5e1',
                      backgroundColor: kdsFulfilmentFilter === fType ? '#2563eb' : '#ffffff',
                      color: kdsFulfilmentFilter === fType ? '#ffffff' : '#334155',
                      fontSize: '0.8125rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {fType.replace(/_/g, ' ')}
                  </button>
                ),
              )}
            </div>

            {loading && orders.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '4rem', color: '#64748b' }}>
                Fetching live kitchen orders...
              </div>
            ) : orders.length === 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: '4rem 2rem',
                  backgroundColor: '#ffffff',
                  borderRadius: '12px',
                  border: '1px solid #e2e8f0',
                }}
              >
                <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>🍽️</div>
                <h3 style={{ margin: 0, color: '#1e293b' }}>No active orders found</h3>
                <p style={{ color: '#64748b', fontSize: '0.875rem', marginTop: '0.5rem' }}>
                  Orders placed by customers in Bengaluru will appear here in real time.
                </p>
              </div>
            ) : (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))',
                  gap: '1.25rem',
                }}
              >
                {orders.map((order) => {
                  const isPlaced = order.status === 'PLACED';
                  const isAccepted = order.status === 'ACCEPTED';
                  const isPreparing = order.status === 'PREPARING';
                  const isReady = order.status === 'READY_FOR_PICKUP';
                  const isTerminal = ['FULFILLED', 'REJECTED', 'CANCELLED_BY_CUSTOMER'].includes(order.status);

                  return (
                    <div
                      key={order.id}
                      style={{
                        backgroundColor: '#ffffff',
                        borderRadius: '10px',
                        border: isPlaced ? '2px solid #f97316' : '1px solid #e2e8f0',
                        boxShadow: '0 2px 10px rgba(0,0,0,0.04)',
                        overflow: 'hidden',
                        display: 'flex',
                        flexDirection: 'column',
                      }}
                    >
                      {/* Card Header */}
                      <div
                        style={{
                          padding: '1rem',
                          backgroundColor: isPlaced ? '#fff7ed' : '#f8fafc',
                          borderBottom: '1px solid #e2e8f0',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '1.05rem', color: '#0f172a' }}>
                            #{order.orderNumber}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                            {new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                          <span
                            style={{
                              padding: '0.25rem 0.6rem',
                              borderRadius: '4px',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              backgroundColor:
                                order.fulfilmentType === 'DINE_IN'
                                  ? '#dbeafe'
                                  : order.fulfilmentType === 'DELIVERY'
                                  ? '#fef3c7'
                                  : '#e0e7ff',
                              color:
                                order.fulfilmentType === 'DINE_IN'
                                  ? '#1e40af'
                                  : order.fulfilmentType === 'DELIVERY'
                                  ? '#92400e'
                                  : '#3730a3',
                            }}
                          >
                            {order.fulfilmentType}
                          </span>
                          <span
                            style={{
                              padding: '0.25rem 0.6rem',
                              borderRadius: '4px',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              backgroundColor: isPlaced
                                ? '#ffedd5'
                                : isAccepted || isPreparing
                                ? '#fef9c3'
                                : isReady
                                ? '#dcfce7'
                                : '#f1f5f9',
                              color: isPlaced
                                ? '#c2410c'
                                : isAccepted || isPreparing
                                ? '#854d0e'
                                : isReady
                                ? '#166534'
                                : '#475569',
                            }}
                          >
                            {order.status}
                          </span>
                        </div>
                      </div>

                      {/* Customer / Fulfillment Info */}
                      <div style={{ padding: '0.75rem 1rem', borderBottom: '1px solid #f1f5f9', fontSize: '0.85rem' }}>
                        {order.user && (
                          <div style={{ color: '#334155', fontWeight: 600 }}>
                            👤 {order.user.profile?.firstName || 'Customer'} {order.user.profile?.lastName || ''}
                            {order.user.phone ? ` • ${order.user.phone}` : ''}
                          </div>
                        )}
                        {order.fulfilmentType === 'DINE_IN' && (
                          <div style={{ color: '#1e40af', fontWeight: 600, fontSize: '0.85rem', marginTop: '0.25rem' }}>
                            🪑 Table {order.table?.tableNumber || 'Unassigned'}{order.table?.sectionName ? ` (${order.table.sectionName})` : ''}
                          </div>
                        )}
                        {order.deliveryDetail?.address && (
                          <div style={{ color: '#64748b', fontSize: '0.8rem', marginTop: '0.25rem' }}>
                            📍 {order.deliveryDetail.address.addressLine1}, {order.deliveryDetail.address.pinCode}
                          </div>
                        )}
                        {order.deliveryDetail?.riderName && (
                          <div style={{ color: '#0369a1', fontWeight: 600, fontSize: '0.8rem', marginTop: '0.25rem' }}>
                            🛵 Rider: {order.deliveryDetail.riderName} {order.deliveryDetail.riderPhone ? `(${order.deliveryDetail.riderPhone})` : ''}
                          </div>
                        )}
                        {order.pickupCode && (
                          <div style={{ color: '#4338ca', fontWeight: 600, fontSize: '0.8rem', marginTop: '0.25rem' }}>
                            🏷️ Pickup Code: {order.pickupCode}
                          </div>
                        )}
                      </div>

                      {/* Items List */}
                      <div style={{ padding: '1rem', flex: 1 }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                          {order.items?.map((item) => (
                            <div
                              key={item.id}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                fontSize: '0.9rem',
                                color: '#1e293b',
                              }}
                            >
                              <span>
                                <strong style={{ color: '#ea580c' }}>{item.quantity}x</strong> {item.name}
                              </span>
                              <span style={{ color: '#64748b' }}>₹{((item.itemPricePaise * item.quantity) / 100).toFixed(0)}</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Financial Footer */}
                      <div
                        style={{
                          padding: '0.75rem 1rem',
                          backgroundColor: '#f8fafc',
                          borderTop: '1px solid #e2e8f0',
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontWeight: 700,
                          fontSize: '0.95rem',
                          color: '#0f172a',
                        }}
                      >
                        <span>Total Amount</span>
                        <span>₹{(order.totalAmountPaise / 100).toFixed(2)}</span>
                      </div>

                      {/* KDS Action Buttons */}
                      <div style={{ padding: '0.75rem 1rem', borderTop: '1px solid #e2e8f0', display: 'flex', gap: '0.5rem' }}>
                        {isPlaced && (
                          <>
                            <button
                              disabled={actionLoadingId === order.id}
                              onClick={() => handleAcceptOrder(order.id, 20)}
                              style={{
                                flex: 2,
                                backgroundColor: '#16a34a',
                                color: '#fff',
                                border: 'none',
                                padding: '0.6rem',
                                borderRadius: '6px',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              ✓ Accept (20m)
                            </button>
                            <button
                              disabled={actionLoadingId === order.id}
                              onClick={() => setRejectionModalOrder(order)}
                              style={{
                                flex: 1,
                                backgroundColor: '#dc2626',
                                color: '#fff',
                                border: 'none',
                                padding: '0.6rem',
                                borderRadius: '6px',
                                fontWeight: 600,
                                cursor: 'pointer',
                              }}
                            >
                              ✕ Reject
                            </button>
                          </>
                        )}

                        {isAccepted && (
                          <button
                            disabled={actionLoadingId === order.id}
                            onClick={() => handleUpdateOrderStatus(order.id, 'PREPARING')}
                            style={{
                              flex: 1,
                              backgroundColor: '#f59e0b',
                              color: '#fff',
                              border: 'none',
                              padding: '0.6rem',
                              borderRadius: '6px',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            👨‍🍳 Start Preparing
                          </button>
                        )}

                        {isPreparing && (
                          <button
                            disabled={actionLoadingId === order.id}
                            onClick={() => handleUpdateOrderStatus(order.id, 'READY_FOR_PICKUP')}
                            style={{
                              flex: 1,
                              backgroundColor: '#2563eb',
                              color: '#fff',
                              border: 'none',
                              padding: '0.6rem',
                              borderRadius: '6px',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            🔔 Mark Ready for Pickup
                          </button>
                        )}

                        {isReady && (
                          order.fulfilmentType === 'DELIVERY' ? (
                            <button
                              disabled={actionLoadingId === order.id}
                              onClick={() => {
                                setRiderModalOrder(order);
                                setRiderName('');
                                setRiderPhone('');
                              }}
                              style={{
                                flex: 1,
                                backgroundColor: '#ea580c',
                                color: '#fff',
                                border: 'none',
                                padding: '0.6rem',
                                borderRadius: '6px',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              🛵 Assign Rider & Dispatch
                            </button>
                          ) : (
                            <button
                              disabled={actionLoadingId === order.id}
                              onClick={() =>
                                handleUpdateOrderStatus(
                                  order.id,
                                  order.fulfilmentType === 'DINE_IN' ? 'SERVED' : 'FULFILLED',
                                )
                              }
                              style={{
                                flex: 1,
                                backgroundColor: '#059669',
                                color: '#fff',
                                border: 'none',
                                padding: '0.6rem',
                                borderRadius: '6px',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              {order.fulfilmentType === 'DINE_IN' ? '🍽️ Mark Served' : '✅ Complete Order'}
                            </button>
                          )
                        )}

                        {order.status === 'SERVED' && (
                          <button
                            disabled={actionLoadingId === order.id}
                            onClick={() => handleUpdateOrderStatus(order.id, 'FULFILLED')}
                            style={{
                              flex: 1,
                              backgroundColor: '#16a34a',
                              color: '#fff',
                              border: 'none',
                              padding: '0.6rem',
                              borderRadius: '6px',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            ✅ Mark Fulfilled / Bill Paid
                          </button>
                        )}

                        {order.status === 'OUT_FOR_DELIVERY' && (
                          <button
                            disabled={actionLoadingId === order.id}
                            onClick={() => handleUpdateOrderStatus(order.id, 'FULFILLED')}
                            style={{
                              flex: 1,
                              backgroundColor: '#16a34a',
                              color: '#fff',
                              border: 'none',
                              padding: '0.6rem',
                              borderRadius: '6px',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            ✅ Confirm Delivered
                          </button>
                        )}

                        {isTerminal && (
                          <div style={{ fontSize: '0.85rem', color: '#64748b', textAlign: 'center', width: '100%' }}>
                            Order lifecycle completed ({order.status})
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: MENU ITEMS */}
        {activeTab === 'ITEMS' && (
          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '1.5rem',
                flexWrap: 'wrap',
                gap: '1rem',
              }}
            >
              <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                <input
                  type="text"
                  placeholder="Search dishes..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{
                    padding: '0.6rem 1rem',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.9rem',
                    width: '260px',
                  }}
                />
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  style={{
                    padding: '0.6rem 1rem',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.9rem',
                  }}
                >
                  <option value="ALL">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <button
                onClick={() => {
                  setEditingItem(null);
                  setItemForm({
                    name: '',
                    description: '',
                    categoryId: categories[0]?.id || '',
                    dietaryType: DietaryType.VEG,
                    priceRupees: 140,
                    preparationTimeMinutes: 15,
                    imageUrl: '',
                  });
                  setShowAddItemModal(true);
                }}
                style={{
                  backgroundColor: '#ea580c',
                  color: '#ffffff',
                  border: 'none',
                  padding: '0.65rem 1.25rem',
                  borderRadius: '6px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                + Add Menu Item
              </button>
            </div>

            {filteredItems.length === 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: '3rem',
                  backgroundColor: '#ffffff',
                  borderRadius: '8px',
                  border: '1px solid #e2e8f0',
                }}
              >
                No items match your criteria.
              </div>
            ) : (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
                  gap: '1.25rem',
                }}
              >
                {filteredItems.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      backgroundColor: '#ffffff',
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      padding: '1.25rem',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <h4 style={{ margin: '0 0 0.5rem 0', color: '#0f172a', fontSize: '1.1rem' }}>
                          {item.name}
                        </h4>
                        <span
                          style={{
                            fontSize: '0.75rem',
                            padding: '0.2rem 0.5rem',
                            borderRadius: '4px',
                            fontWeight: 700,
                            backgroundColor: item.dietaryType === DietaryType.VEG ? '#dcfce7' : '#fee2e2',
                            color: item.dietaryType === DietaryType.VEG ? '#166534' : '#991b1b',
                          }}
                        >
                          {item.dietaryType}
                        </span>
                      </div>
                      <p style={{ color: '#64748b', fontSize: '0.85rem', margin: '0 0 1rem 0' }}>
                        {item.description || 'No description provided'}
                      </p>
                    </div>

                    <div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          borderTop: '1px solid #f1f5f9',
                          paddingTop: '0.75rem',
                          marginBottom: '0.75rem',
                        }}
                      >
                        <span style={{ fontWeight: 700, fontSize: '1.1rem', color: '#0f172a' }}>
                          ₹{(item.basePricePaise / 100).toFixed(0)}
                        </span>
                        <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                          ⏱️ {item.preparationTimeMinutes} min
                        </span>
                      </div>

                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <button
                          onClick={() => handleToggleAvailability(item)}
                          style={{
                            flex: 1,
                            padding: '0.5rem',
                            borderRadius: '4px',
                            border: '1px solid',
                            borderColor: item.isAvailable ? '#16a34a' : '#dc2626',
                            backgroundColor: item.isAvailable ? '#f0fdf4' : '#fef2f2',
                            color: item.isAvailable ? '#16a34a' : '#dc2626',
                            fontWeight: 600,
                            fontSize: '0.8rem',
                            cursor: 'pointer',
                          }}
                        >
                          {item.isAvailable ? '✓ Available' : '86-ed (Sold Out)'}
                        </button>
                        <button
                          onClick={() => {
                            setEditingItem(item);
                            setItemForm({
                              name: item.name,
                              description: item.description || '',
                              categoryId: item.categoryId,
                              dietaryType: item.dietaryType,
                              priceRupees: item.basePricePaise / 100,
                              preparationTimeMinutes: item.preparationTimeMinutes,
                              imageUrl: item.images?.[0]?.imageUrl || '',
                            });
                            setShowAddItemModal(true);
                          }}
                          style={{
                            padding: '0.5rem 0.75rem',
                            borderRadius: '4px',
                            border: '1px solid #cbd5e1',
                            backgroundColor: '#ffffff',
                            color: '#475569',
                            fontWeight: 600,
                            fontSize: '0.8rem',
                            cursor: 'pointer',
                          }}
                        >
                          Edit
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: CATEGORIES */}
        {activeTab === 'CATEGORIES' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '1.5rem' }}>
              <button
                onClick={() => setShowAddCategoryModal(true)}
                style={{
                  backgroundColor: '#ea580c',
                  color: '#ffffff',
                  border: 'none',
                  padding: '0.65rem 1.25rem',
                  borderRadius: '6px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                + Add Category
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  style={{
                    backgroundColor: '#ffffff',
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    padding: '1rem 1.5rem',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div>
                    <h4 style={{ margin: 0, color: '#0f172a' }}>{cat.name}</h4>
                    {cat.description && (
                      <p style={{ margin: '0.25rem 0 0 0', color: '#64748b', fontSize: '0.85rem' }}>
                        {cat.description}
                      </p>
                    )}
                  </div>
                  <span style={{ color: '#64748b', fontSize: '0.85rem' }}>
                    {cat._count?.items ?? 0} items
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TABLES & QR CODE MANAGEMENT VIEW */}
        {activeTab === 'TABLES' && (
          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '1.5rem',
              }}
            >
              <div>
                <h2 style={{ margin: '0 0 0.25rem 0', color: '#0f172a' }}>Dine-In Tables & QR Management</h2>
                <p style={{ margin: 0, color: '#64748b', fontSize: '0.875rem' }}>
                  Manage tables, seating capacity, sections, and cryptographically signed HMAC table QR codes.
                </p>
              </div>
              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <button
                  onClick={() => {
                    setEditingTable(null);
                    setTableForm({ tableNumber: '', seatingCapacity: 4, sectionName: '', isActive: true });
                    setShowAddTableModal(true);
                  }}
                  style={{
                    backgroundColor: '#ea580c',
                    color: '#ffffff',
                    border: 'none',
                    padding: '0.6rem 1.2rem',
                    borderRadius: '6px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  + Add Table
                </button>
                <button
                  onClick={loadTables}
                  style={{
                    backgroundColor: '#ffffff',
                    border: '1px solid #cbd5e1',
                    padding: '0.6rem 1.2rem',
                    borderRadius: '6px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  🔄 Refresh Tables
                </button>
              </div>
            </div>

            {tables.length === 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: '3rem',
                  backgroundColor: '#ffffff',
                  borderRadius: '8px',
                  border: '1px solid #e2e8f0',
                }}
              >
                No dining tables configured for this restaurant. Click "+ Add Table" above to create one.
              </div>
            ) : (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))',
                  gap: '1.25rem',
                }}
              >
                {tables.map((tbl) => (
                  <div
                    key={tbl.tableId}
                    style={{
                      backgroundColor: '#ffffff',
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      padding: '1.25rem',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                        <h3 style={{ margin: 0, color: '#0f172a', fontSize: '1.25rem' }}>
                          Table {tbl.tableNumber}
                        </h3>
                        <span
                          style={{
                            fontSize: '0.75rem',
                            padding: '0.25rem 0.6rem',
                            borderRadius: '999px',
                            fontWeight: 700,
                            backgroundColor: tbl.hasActiveToken ? '#dcfce7' : '#fee2e2',
                            color: tbl.hasActiveToken ? '#166534' : '#991b1b',
                          }}
                        >
                          {tbl.hasActiveToken ? '🟢 Active QR Token' : '🔴 Revoked / Inactive'}
                        </span>
                      </div>

                      <div style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1rem', lineHeight: '1.5' }}>
                        <div><strong>Capacity:</strong> {tbl.seatingCapacity} seats</div>
                        {tbl.sectionName && <div><strong>Section:</strong> {tbl.sectionName}</div>}
                        <div><strong>Status:</strong> {tbl.isActive ? 'In Service' : 'Out of Service'}</div>
                        {tbl.hasActiveToken && tbl.activeTokenHash && (
                          <div style={{ wordBreak: 'break-all', marginTop: '0.25rem' }}>
                            <strong>Token Hash:</strong> <code style={{ fontSize: '0.75rem' }}>{tbl.activeTokenHash.slice(0, 16)}...</code>
                          </div>
                        )}
                        {tbl.generatedAt && (
                          <div>
                            <strong>Generated:</strong> {new Date(tbl.generatedAt).toLocaleString()}
                          </div>
                        )}
                      </div>
                    </div>

                    <div>
                      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', borderTop: '1px solid #f1f5f9', paddingTop: '0.75rem' }}>
                        <button
                          onClick={() => handleGenerateQr(tbl.tableId, tbl.tableNumber)}
                          style={{
                            flex: 1,
                            backgroundColor: '#ea580c',
                            color: '#ffffff',
                            border: 'none',
                            padding: '0.5rem 0.75rem',
                            borderRadius: '6px',
                            fontWeight: 600,
                            fontSize: '0.85rem',
                            cursor: 'pointer',
                          }}
                        >
                          Generate QR
                        </button>
                        <button
                          onClick={() => handleRevokeQr(tbl.tableId, tbl.tableNumber)}
                          disabled={!tbl.hasActiveToken}
                          style={{
                            backgroundColor: tbl.hasActiveToken ? '#fef2f2' : '#f8fafc',
                            color: tbl.hasActiveToken ? '#dc2626' : '#94a3b8',
                            border: `1px solid ${tbl.hasActiveToken ? '#fecaca' : '#e2e8f0'}`,
                            padding: '0.5rem 0.75rem',
                            borderRadius: '6px',
                            fontWeight: 600,
                            fontSize: '0.85rem',
                            cursor: tbl.hasActiveToken ? 'pointer' : 'not-allowed',
                          }}
                        >
                          Revoke QR
                        </button>
                        <button
                          onClick={() => handleInspectQr(tbl.tableId)}
                          style={{
                            backgroundColor: '#f1f5f9',
                            color: '#334155',
                            border: '1px solid #cbd5e1',
                            padding: '0.5rem 0.75rem',
                            borderRadius: '6px',
                            fontWeight: 600,
                            fontSize: '0.85rem',
                            cursor: 'pointer',
                          }}
                        >
                          Inspect
                        </button>
                      </div>

                      <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                        <button
                          onClick={() => {
                            setEditingTable(tbl);
                            setTableForm({
                              tableNumber: tbl.tableNumber,
                              seatingCapacity: tbl.seatingCapacity,
                              sectionName: tbl.sectionName || '',
                              isActive: tbl.isActive,
                            });
                            setShowAddTableModal(true);
                          }}
                          style={{
                            flex: 1,
                            backgroundColor: '#ffffff',
                            color: '#475569',
                            border: '1px solid #cbd5e1',
                            padding: '0.4rem 0.6rem',
                            borderRadius: '4px',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          ✏️ Edit
                        </button>
                        <button
                          onClick={() => handleToggleTableStatus(tbl)}
                          style={{
                            flex: 1,
                            backgroundColor: tbl.isActive ? '#fef3c7' : '#ecfdf5',
                            color: tbl.isActive ? '#92400e' : '#065f46',
                            border: `1px solid ${tbl.isActive ? '#fde68a' : '#a7f3d0'}`,
                            padding: '0.4rem 0.6rem',
                            borderRadius: '4px',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          {tbl.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                        <button
                          onClick={() => handleDeleteTable(tbl)}
                          style={{
                            backgroundColor: '#ffffff',
                            color: '#dc2626',
                            border: '1px solid #fecaca',
                            padding: '0.4rem 0.6rem',
                            borderRadius: '4px',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          🗑️ Delete
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 5: FINANCE & SETTLEMENT PAYOUTS (Phase 6) */}
        {activeTab === 'FINANCE' && (
          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '1.5rem',
              }}
            >
              <div>
                <h2 style={{ margin: '0 0 0.25rem 0', color: '#0f172a' }}>Financial Statements & Payouts</h2>
                <p style={{ margin: 0, color: '#64748b', fontSize: '0.875rem' }}>
                  Track gross order sales, cash collected by staff, platform commission deductions, and official bank disbursement payouts.
                </p>
              </div>
              <button
                onClick={loadSettlements}
                style={{
                  backgroundColor: '#ffffff',
                  border: '1px solid #cbd5e1',
                  padding: '0.5rem 1rem',
                  borderRadius: '6px',
                  fontWeight: 600,
                  fontSize: '0.875rem',
                  cursor: 'pointer',
                }}
              >
                🔄 Refresh Statements
              </button>
            </div>

            {/* Financial KPI Summary Cards */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: '1rem',
                marginBottom: '1.5rem',
              }}
            >
              <div style={{ backgroundColor: '#ffffff', padding: '1.25rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 600 }}>TOTAL GROSS SALES</div>
                <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#0f172a', marginTop: '0.25rem' }}>
                  ₹{(settlements.reduce((sum, s) => sum + s.grossOrderValuePaise, 0) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
                <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '0.25rem' }}>
                  Across {settlements.length} settlement cycles
                </div>
              </div>

              <div style={{ backgroundColor: '#ffffff', padding: '1.25rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 600 }}>DIRECT CASH COLLECTED</div>
                <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#2563eb', marginTop: '0.25rem' }}>
                  ₹{(settlements.reduce((sum, s) => sum + s.cashCollectedPaise, 0) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
                <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '0.25rem' }}>
                  Collected directly by restaurant staff
                </div>
              </div>

              <div style={{ backgroundColor: '#ffffff', padding: '1.25rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 600 }}>PLATFORM COMMISSION & TAX</div>
                <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#64748b', marginTop: '0.25rem' }}>
                  ₹{(settlements.reduce((sum, s) => sum + s.platformCommissionPaise + s.taxOnCommissionPaise, 0) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
                <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '0.25rem' }}>
                  Includes 18.00% GST on commission
                </div>
              </div>

              <div style={{ backgroundColor: '#ffffff', padding: '1.25rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 600 }}>TOTAL NET BANK PAYOUTS</div>
                <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#047857', marginTop: '0.25rem' }}>
                  ₹{(settlements.reduce((sum, s) => sum + s.netPayoutPaise, 0) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
                <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '0.25rem' }}>
                  Net funds disbursed to merchant bank
                </div>
              </div>
            </div>

            {/* Settlements Table */}
            <div style={{ backgroundColor: '#ffffff', borderRadius: '8px', border: '1px solid #e2e8f0', padding: '1.25rem' }}>
              <h3 style={{ margin: '0 0 1rem 0', fontSize: '1.1rem', color: '#0f172a' }}>Settlement Cycle Statements</h3>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #e2e8f0', color: '#475569' }}>
                    <th style={{ padding: '0.6rem 0.75rem' }}>Reference</th>
                    <th style={{ padding: '0.6rem 0.75rem' }}>Settlement Period</th>
                    <th style={{ padding: '0.6rem 0.75rem', textAlign: 'right' }}>Gross Sales (₹)</th>
                    <th style={{ padding: '0.6rem 0.75rem', textAlign: 'right' }}>Cash Retained (₹)</th>
                    <th style={{ padding: '0.6rem 0.75rem', textAlign: 'right' }}>Platform Fees (₹)</th>
                    <th style={{ padding: '0.6rem 0.75rem', textAlign: 'right' }}>Net Bank Payout (₹)</th>
                    <th style={{ padding: '0.6rem 0.75rem' }}>Status</th>
                    <th style={{ padding: '0.6rem 0.75rem' }}>Bank Reference / UTR</th>
                    <th style={{ padding: '0.6rem 0.75rem' }}>Disbursed Date</th>
                  </tr>
                </thead>
                <tbody>
                  {settlements.map((s) => (
                    <tr key={s.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '0.6rem 0.75rem', fontWeight: 700 }}>
                        <code>{s.settlementReference}</code>
                      </td>
                      <td style={{ padding: '0.6rem 0.75rem', color: '#475569', fontSize: '0.8rem' }}>
                        {new Date(s.periodStart).toLocaleDateString()} — {new Date(s.periodEnd).toLocaleDateString()}
                      </td>
                      <td style={{ padding: '0.6rem 0.75rem', textAlign: 'right', fontWeight: 600 }}>
                        ₹{(s.grossOrderValuePaise / 100).toFixed(2)}
                      </td>
                      <td style={{ padding: '0.6rem 0.75rem', textAlign: 'right', color: '#2563eb' }}>
                        -₹{(s.cashCollectedPaise / 100).toFixed(2)}
                      </td>
                      <td style={{ padding: '0.6rem 0.75rem', textAlign: 'right', color: '#64748b' }}>
                        -₹{((s.platformCommissionPaise + s.taxOnCommissionPaise) / 100).toFixed(2)}
                      </td>
                      <td style={{ padding: '0.6rem 0.75rem', textAlign: 'right', fontWeight: 800, color: '#047857' }}>
                        ₹{(s.netPayoutPaise / 100).toFixed(2)}
                      </td>
                      <td style={{ padding: '0.6rem 0.75rem' }}>
                        <span
                          style={{
                            padding: '0.2rem 0.5rem',
                            borderRadius: '4px',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            backgroundColor:
                              s.status === 'DISBURSED'
                                ? '#dcfce7'
                                : s.status === 'APPROVED'
                                ? '#dbeafe'
                                : s.status === 'BLOCKED_PENDING_POLICY'
                                ? '#fee2e2'
                                : '#fef9c3',
                            color:
                              s.status === 'DISBURSED'
                                ? '#166534'
                                : s.status === 'APPROVED'
                                ? '#1e40af'
                                : s.status === 'BLOCKED_PENDING_POLICY'
                                ? '#991b1b'
                                : '#854d0e',
                          }}
                        >
                          {s.status}
                        </span>
                        {s.policyBlockedReason && (
                          <div style={{ fontSize: '0.7rem', color: '#dc2626', marginTop: '0.2rem' }}>
                            {s.policyBlockedReason}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '0.6rem 0.75rem', fontSize: '0.8rem', color: '#475569' }}>
                        {s.payoutTransactionRef || '—'}
                      </td>
                      <td style={{ padding: '0.6rem 0.75rem', color: '#64748b', fontSize: '0.8rem' }}>
                        {s.disbursedAt ? new Date(s.disbursedAt).toLocaleString() : 'Pending'}
                      </td>
                    </tr>
                  ))}
                  {settlements.length === 0 && (
                    <tr>
                      <td colSpan={9} style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8' }}>
                        No settlement statements generated for this restaurant yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* GENERATED QR MODAL */}
      {generatedQrDisplay && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            zIndex: 1000,
          }}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '8px',
              maxWidth: '550px',
              width: '100%',
              padding: '1.5rem',
            }}
          >
            <h3 style={{ margin: '0 0 0.5rem 0', color: '#0f172a' }}>
              Table {generatedQrDisplay.tableNumber} — New QR Code
            </h3>
            <p style={{ color: '#166534', fontSize: '0.85rem', backgroundColor: '#dcfce7', padding: '0.5rem', borderRadius: '4px' }}>
              ✓ Replacement QR token generated. Any prior QR tokens for Table {generatedQrDisplay.tableNumber} have been invalidated.
            </p>
            <div style={{ margin: '1rem 0' }}>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#475569', marginBottom: '0.25rem' }}>
                Customer Dine-In Ordering URL:
              </label>
              <input
                readOnly
                type="text"
                value={`http://localhost:3002/?token=${generatedQrDisplay.token}`}
                style={{
                  width: '100%',
                  padding: '0.6rem',
                  borderRadius: '4px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.8rem',
                  fontFamily: 'monospace',
                  backgroundColor: '#f8fafc',
                }}
              />
            </div>
            <div style={{ margin: '1rem 0' }}>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#475569', marginBottom: '0.25rem' }}>
                Cryptographic HMAC Signed Token:
              </label>
              <textarea
                readOnly
                rows={3}
                value={generatedQrDisplay.token}
                style={{
                  width: '100%',
                  padding: '0.6rem',
                  borderRadius: '4px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.75rem',
                  fontFamily: 'monospace',
                  backgroundColor: '#f8fafc',
                }}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button
                onClick={() => setGeneratedQrDisplay(null)}
                style={{
                  padding: '0.5rem 1.25rem',
                  borderRadius: '6px',
                  backgroundColor: '#0f172a',
                  color: '#ffffff',
                  border: 'none',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INSPECT QR AUDIT DETAILS MODAL */}
      {selectedTableQrDetails && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            zIndex: 1000,
          }}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '8px',
              maxWidth: '550px',
              width: '100%',
              padding: '1.5rem',
              maxHeight: '80vh',
              overflowY: 'auto',
            }}
          >
            <h3 style={{ margin: '0 0 1rem 0', color: '#0f172a' }}>
              Table {selectedTableQrDetails.tableNumber} — QR Token Audit
            </h3>
            <div style={{ fontSize: '0.85rem', lineHeight: '1.6', color: '#334155' }}>
              <div><strong>Active Token:</strong> {selectedTableQrDetails.hasActiveToken ? 'YES (Valid)' : 'NO (Revoked / None)'}</div>
              <div><strong>Total Historical Tokens:</strong> {selectedTableQrDetails.totalTokensGenerated}</div>
              {selectedTableQrDetails.activeTokenHash && (
                <div><strong>Current Token Hash:</strong> <code style={{ fontSize: '0.75rem' }}>{selectedTableQrDetails.activeTokenHash}</code></div>
              )}
            </div>

            {selectedTableQrDetails.recentTokens?.length > 0 && (
              <div style={{ marginTop: '1rem' }}>
                <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.9rem' }}>Recent Token History</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {selectedTableQrDetails.recentTokens.map((t: any) => (
                    <div
                      key={t.id}
                      style={{
                        padding: '0.5rem',
                        backgroundColor: '#f8fafc',
                        borderRadius: '4px',
                        border: '1px solid #e2e8f0',
                        fontSize: '0.75rem',
                      }}
                    >
                      <div><strong>Hash:</strong> {t.tokenHash.slice(0, 20)}...</div>
                      <div><strong>Status:</strong> {t.isRevoked ? '❌ Revoked' : '✅ Active'}</div>
                      <div><strong>Created:</strong> {new Date(t.createdAt).toLocaleString()}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.25rem' }}>
              <button
                onClick={() => setSelectedTableQrDetails(null)}
                style={{
                  padding: '0.5rem 1rem',
                  borderRadius: '6px',
                  backgroundColor: '#0f172a',
                  color: '#ffffff',
                  border: 'none',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REJECTION REASON MODAL */}
      {rejectionModalOrder && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '8px',
              maxWidth: '450px',
              width: '100%',
              padding: '1.5rem',
            }}
          >
            <h3 style={{ margin: '0 0 1rem 0', color: '#991b1b' }}>
              Reject Order #{rejectionModalOrder.orderNumber}
            </h3>
            <p style={{ color: '#475569', fontSize: '0.875rem', marginBottom: '1rem' }}>
              Please specify the business reason for rejecting this order. The customer will be informed and refunded immediately.
            </p>
            <textarea
              required
              rows={3}
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="e.g. Ingredients 86-ed, kitchen over-capacity during rush hour"
              style={{
                width: '100%',
                padding: '0.75rem',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.9rem',
                boxSizing: 'border-box',
                marginBottom: '1.25rem',
              }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button
                onClick={() => setRejectionModalOrder(null)}
                style={{
                  padding: '0.5rem 1rem',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleRejectOrder}
                disabled={!rejectionReason.trim()}
                style={{
                  padding: '0.5rem 1rem',
                  borderRadius: '6px',
                  backgroundColor: '#dc2626',
                  color: '#ffffff',
                  border: 'none',
                  fontWeight: 600,
                  cursor: rejectionReason.trim() ? 'pointer' : 'not-allowed',
                }}
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT ITEM MODAL */}
      {showAddItemModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '8px',
              maxWidth: '500px',
              width: '100%',
              padding: '1.5rem',
              maxHeight: '90vh',
              overflowY: 'auto',
            }}
          >
            <h3 style={{ margin: '0 0 1.25rem 0' }}>{editingItem ? 'Edit Menu Item' : 'Add New Item'}</h3>
            <form onSubmit={handleSaveItem} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                  Item Name
                </label>
                <input
                  required
                  type="text"
                  value={itemForm.name}
                  onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
                  style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                  Category
                </label>
                <select
                  value={itemForm.categoryId}
                  onChange={(e) => setItemForm({ ...itemForm, categoryId: e.target.value })}
                  style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                    Price (₹ INR)
                  </label>
                  <input
                    required
                    type="number"
                    min="1"
                    value={itemForm.priceRupees}
                    onChange={(e) => setItemForm({ ...itemForm, priceRupees: Number(e.target.value) })}
                    style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                    Prep Time (min)
                  </label>
                  <input
                    required
                    type="number"
                    min="1"
                    value={itemForm.preparationTimeMinutes}
                    onChange={(e) => setItemForm({ ...itemForm, preparationTimeMinutes: Number(e.target.value) })}
                    style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                  Dietary Classification
                </label>
                <select
                  value={itemForm.dietaryType}
                  onChange={(e) => setItemForm({ ...itemForm, dietaryType: e.target.value as DietaryType })}
                  style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                >
                  <option value={DietaryType.VEG}>Vegetarian (Veg)</option>
                  <option value={DietaryType.NON_VEG}>Non-Vegetarian</option>
                  <option value={DietaryType.EGG}>Egg</option>
                  <option value={DietaryType.VEGAN}>Vegan</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                  Description
                </label>
                <textarea
                  rows={2}
                  value={itemForm.description}
                  onChange={(e) => setItemForm({ ...itemForm, description: e.target.value })}
                  style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setShowAddItemModal(false)}
                  style={{ padding: '0.6rem 1rem', borderRadius: '4px', border: '1px solid #cbd5e1', backgroundColor: '#fff', cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{ padding: '0.6rem 1.25rem', borderRadius: '4px', backgroundColor: '#ea580c', color: '#fff', border: 'none', fontWeight: 600, cursor: 'pointer' }}
                >
                  Save Item
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD CATEGORY MODAL */}
      {showAddCategoryModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
        >
          <div style={{ backgroundColor: '#ffffff', borderRadius: '8px', maxWidth: '400px', width: '100%', padding: '1.5rem' }}>
            <h3 style={{ margin: '0 0 1rem 0' }}>Add Menu Category</h3>
            <form onSubmit={handleCreateCategory} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                  Category Name
                </label>
                <input
                  required
                  type="text"
                  value={categoryForm.name}
                  onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })}
                  placeholder="e.g. Starters, Desserts"
                  style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button
                  type="button"
                  onClick={() => setShowAddCategoryModal(false)}
                  style={{ padding: '0.6rem 1rem', borderRadius: '4px', border: '1px solid #cbd5e1', backgroundColor: '#fff', cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{ padding: '0.6rem 1.25rem', borderRadius: '4px', backgroundColor: '#ea580c', color: '#fff', border: 'none', fontWeight: 600, cursor: 'pointer' }}
                >
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RIDER ASSIGNMENT MODAL (Phase 7 Delivery) */}
      {riderModalOrder && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            zIndex: 1000,
          }}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '8px',
              maxWidth: '450px',
              width: '100%',
              padding: '1.5rem',
            }}
          >
            <h3 style={{ margin: '0 0 0.5rem 0', color: '#0f172a' }}>
              🛵 Dispatch Delivery: #{riderModalOrder.orderNumber}
            </h3>
            <p style={{ color: '#475569', fontSize: '0.875rem', marginBottom: '1.25rem' }}>
              Assign your in-house or contracted delivery partner details. This will update the customer tracking screen and mark the order as <strong>Out for Delivery</strong>.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                  Rider / Driver Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Ramesh Kumar"
                  value={riderName}
                  onChange={(e) => setRiderName(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.6rem',
                    borderRadius: '4px',
                    border: '1px solid #cbd5e1',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                  Rider Contact Phone
                </label>
                <input
                  type="tel"
                  placeholder="e.g. +91 98765 43210"
                  value={riderPhone}
                  onChange={(e) => setRiderPhone(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.6rem',
                    borderRadius: '4px',
                    border: '1px solid #cbd5e1',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setRiderModalOrder(null)}
                  style={{
                    padding: '0.6rem 1rem',
                    borderRadius: '4px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#fff',
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDispatchDelivery}
                  style={{
                    padding: '0.6rem 1.25rem',
                    borderRadius: '4px',
                    backgroundColor: '#ea580c',
                    color: '#fff',
                    border: 'none',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Dispatch Order
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT TABLE MODAL (Phase 7 Table Management) */}
      {showAddTableModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            zIndex: 1000,
          }}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '8px',
              maxWidth: '450px',
              width: '100%',
              padding: '1.5rem',
            }}
          >
            <h3 style={{ margin: '0 0 1.25rem 0' }}>
              {editingTable ? `Edit Table ${editingTable.tableNumber}` : 'Add New Dining Table'}
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                  Table Number / Identifier *
                </label>
                <input
                  required
                  type="text"
                  placeholder="e.g. T1, T2, Terrace-5"
                  value={tableForm.tableNumber}
                  onChange={(e) => setTableForm({ ...tableForm, tableNumber: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '0.6rem',
                    borderRadius: '4px',
                    border: '1px solid #cbd5e1',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                  Seating Capacity (persons)
                </label>
                <input
                  type="number"
                  min="1"
                  max="50"
                  value={tableForm.seatingCapacity}
                  onChange={(e) => setTableForm({ ...tableForm, seatingCapacity: Number(e.target.value) })}
                  style={{
                    width: '100%',
                    padding: '0.6rem',
                    borderRadius: '4px',
                    border: '1px solid #cbd5e1',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                  Section / Floor Name (optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Main Hall, Rooftop, Garden"
                  value={tableForm.sectionName}
                  onChange={(e) => setTableForm({ ...tableForm, sectionName: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '0.6rem',
                    borderRadius: '4px',
                    border: '1px solid #cbd5e1',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.25rem' }}>
                <input
                  type="checkbox"
                  id="tableActiveCheck"
                  checked={tableForm.isActive}
                  onChange={(e) => setTableForm({ ...tableForm, isActive: e.target.checked })}
                  style={{ width: '16px', height: '16px' }}
                />
                <label htmlFor="tableActiveCheck" style={{ fontSize: '0.875rem', color: '#1e293b', fontWeight: 500 }}>
                  Table is in service (ready for orders)
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setShowAddTableModal(false)}
                  style={{
                    padding: '0.6rem 1rem',
                    borderRadius: '4px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#fff',
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={editingTable ? handleUpdateTable : handleCreateTable}
                  style={{
                    padding: '0.6rem 1.25rem',
                    borderRadius: '4px',
                    backgroundColor: '#ea580c',
                    color: '#fff',
                    border: 'none',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {editingTable ? 'Update Table' : 'Save Table'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
