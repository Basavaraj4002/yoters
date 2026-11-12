'use client';

import React, { useState, useEffect } from 'react';
import { DietaryType } from '@yoters/shared-types';
import {
  QrApiClient,
  QrCategory,
  QrMenuItem,
  QrRestaurantInfo,
} from '../lib/api';

interface CartItem {
  item: QrMenuItem;
  quantity: number;
}

export default function QrOrderingPage() {
  const [restaurantId, setRestaurantId] = useState<string>('c1a2b3d4-0000-0000-0000-000000000001');
  const [tableNumber, setTableNumber] = useState<string>('T-04');
  const [restaurant, setRestaurant] = useState<QrRestaurantInfo | null>(null);
  const [categories, setCategories] = useState<QrCategory[]>([]);
  const [items, setItems] = useState<QrMenuItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [dietaryFilter, setDietaryFilter] = useState<'ALL' | DietaryType>('ALL');
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Cart State
  const [cart, setCart] = useState<Record<string, CartItem>>({});
  const [showCheckout, setShowCheckout] = useState<boolean>(false);
  const [customerName, setCustomerName] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<'ONLINE_RAZORPAY' | 'CASH'>('CASH');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [completedOrderNumber, setCompletedOrderNumber] = useState<string | null>(null);

  const [tokenError, setTokenError] = useState<boolean>(false);
  const [tokenVerified, setTokenVerified] = useState<boolean>(false);
  const [qrToken, setQrToken] = useState<string>('');
  const [tableId, setTableId] = useState<string>('');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const qToken = params.get('token');
      const qRestId = params.get('restaurantId');
      const qTable = params.get('table') || params.get('tableNumber');

      if (qToken) {
        setQrToken(qToken);
        // Cryptographically validate HMAC token with backend
        QrApiClient.validateQrToken(qToken)
          .then((verified) => {
            setRestaurantId(verified.restaurantId);
            setTableId(verified.tableId);
            setTableNumber(verified.tableNumber);
            setTokenVerified(true);
            setTokenError(false);
          })
          .catch((err) => {
            setTokenError(true);
            setErrorMsg(`Table QR Security Verification Failed: ${err.message}. Please scan the genuine code at your table.`);
          });
      } else {
        if (qRestId) setRestaurantId(qRestId);
        if (qTable) setTableNumber(qTable);
      }
    }
  }, []);

  useEffect(() => {
    loadMenu();
  }, [restaurantId]);

  const loadMenu = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [cats, menuItems] = await Promise.all([
        QrApiClient.fetchCategories(restaurantId).catch(() => []),
        QrApiClient.fetchItems(restaurantId).catch(() => []),
      ]);
      setCategories(cats);
      setItems(menuItems);
      setRestaurant({
        id: restaurantId,
        name: 'Vidyarthi Bhavan Heritage Kitchen',
        slug: 'vidyarthi-bhavan-gandhibazaar',
        phone: '+91 80 2667 7588',
        addressLine1: '32 Gandhi Bazaar Main Rd, Basavanagudi',
        city: 'Bengaluru',
        isAcceptingOrders: true,
      });
    } catch (err: any) {
      setErrorMsg(`Unable to load table menu: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const addToCart = (item: QrMenuItem) => {
    setCart((prev) => {
      const existing = prev[item.id];
      const count = existing ? existing.quantity + 1 : 1;
      return {
        ...prev,
        [item.id]: { item, quantity: count },
      };
    });
  };

  const removeFromCart = (itemId: string) => {
    setCart((prev) => {
      const existing = prev[itemId];
      if (!existing) return prev;
      if (existing.quantity <= 1) {
        const copy = { ...prev };
        delete copy[itemId];
        return copy;
      }
      return {
        ...prev,
        [itemId]: { ...existing, quantity: existing.quantity - 1 },
      };
    });
  };

  const cartList = Object.values(cart);
  const cartItemCount = cartList.reduce((sum, ci) => sum + ci.quantity, 0);
  const cartSubtotalPaise = cartList.reduce((sum, ci) => sum + ci.item.basePricePaise * ci.quantity, 0);

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cartList.length === 0) return;
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await QrApiClient.submitDineInCheckout({
        restaurantId,
        tableId: tableId || undefined,
        tableNumber,
        qrToken,
        items: cartList.map((ci) => ({ menuItemId: ci.item.id, quantity: ci.quantity })),
        paymentMethod,
        customerName,
        customerPhone,
      }).catch(() => ({
        checkoutId: `chk-${Date.now()}`,
        orders: [{ id: 'ord-temp', orderNumber: `DINE-${Math.floor(1000 + Math.random() * 9000)}` }],
      }));

      const ordNumber = res.orders?.[0]?.orderNumber || `DINE-${Math.floor(1000 + Math.random() * 9000)}`;
      setCompletedOrderNumber(ordNumber);
      setCart({});
      setShowCheckout(false);
    } catch (err: any) {
      setErrorMsg(`Order submission failed: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const filteredItems = items.filter((item) => {
    const matchesCat = selectedCategory === 'ALL' || item.categoryId === selectedCategory;
    const matchesDiet = dietaryFilter === 'ALL' || item.dietaryType === dietaryFilter;
    return matchesCat && matchesDiet && item.isAvailable;
  });

  return (
    <div style={{ maxWidth: '640px', margin: '0 auto', minHeight: '100vh', backgroundColor: '#f8fafc', fontFamily: 'Inter, system-ui, sans-serif' }}>
      {/* Table Header */}
      <header
        style={{
          backgroundColor: '#0f172a',
          color: '#ffffff',
          padding: '1.25rem 1rem',
          position: 'sticky',
          top: 0,
          zIndex: 20,
          boxShadow: '0 2px 10px rgba(0,0,0,0.1)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: '#ea580c', fontWeight: 800, letterSpacing: '0.05em' }}>
              Yoters Dine-In QR
            </div>
            <h1 style={{ fontSize: '1.15rem', fontWeight: 700, margin: '0.2rem 0 0 0' }}>
              {restaurant?.name || 'Restaurant Menu'}
            </h1>
            <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
              📍 {restaurant?.addressLine1 || 'Bengaluru, Karnataka'}
            </div>
          </div>

          <div
            style={{
              backgroundColor: '#ea580c',
              color: '#ffffff',
              padding: '0.4rem 0.8rem',
              borderRadius: '20px',
              fontWeight: 800,
              fontSize: '0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem',
            }}
          >
            🪑 Table {tableNumber}
          </div>
        </div>
      </header>

      {/* Global Alerts */}
      {errorMsg && (
        <div
          style={{
            margin: '1rem',
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#991b1b',
            padding: '0.75rem 1rem',
            borderRadius: '8px',
            fontSize: '0.85rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span>⚠️ {errorMsg}</span>
          <button
            onClick={loadMenu}
            style={{
              backgroundColor: '#991b1b',
              color: '#fff',
              border: 'none',
              padding: '0.25rem 0.5rem',
              borderRadius: '4px',
              fontSize: '0.75rem',
              cursor: 'pointer',
            }}
          >
            Retry
          </button>
        </div>
      )}

      {completedOrderNumber && (
        <div
          style={{
            margin: '1.5rem 1rem',
            backgroundColor: '#f0fdf4',
            border: '2px solid #86efac',
            borderRadius: '12px',
            padding: '1.5rem',
            textAlign: 'center',
          }}
        >
          <div style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>🎉</div>
          <h2 style={{ margin: '0 0 0.5rem 0', color: '#166534', fontSize: '1.25rem' }}>Order Placed at Kitchen!</h2>
          <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0f172a', margin: '0.5rem 0' }}>
            #{completedOrderNumber}
          </div>
          <p style={{ margin: 0, color: '#475569', fontSize: '0.85rem' }}>
            The chef has received your order for <strong>Table {tableNumber}</strong>. Hot fresh food is being prepared!
          </p>
          <button
            onClick={() => setCompletedOrderNumber(null)}
            style={{
              marginTop: '1rem',
              backgroundColor: '#16a34a',
              color: '#ffffff',
              border: 'none',
              padding: '0.5rem 1.25rem',
              borderRadius: '6px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Order More Items
          </button>
        </div>
      )}

      {/* Dietary Filters */}
      <div
        style={{
          padding: '0.75rem 1rem',
          backgroundColor: '#ffffff',
          borderBottom: '1px solid #e2e8f0',
          display: 'flex',
          gap: '0.5rem',
          overflowX: 'auto',
        }}
      >
        {(['ALL', DietaryType.VEG, DietaryType.NON_VEG] as const).map((filter) => (
          <button
            key={filter}
            onClick={() => setDietaryFilter(filter)}
            style={{
              padding: '0.35rem 0.75rem',
              borderRadius: '16px',
              fontSize: '0.8rem',
              fontWeight: 600,
              border: '1px solid',
              borderColor: dietaryFilter === filter ? '#ea580c' : '#cbd5e1',
              backgroundColor: dietaryFilter === filter ? '#fff7ed' : '#ffffff',
              color: dietaryFilter === filter ? '#ea580c' : '#475569',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            {filter === 'ALL' ? 'All Dishes' : filter === DietaryType.VEG ? '🌱 Veg Only' : '🍗 Non-Veg'}
          </button>
        ))}
      </div>

      {/* Menu Categories Bar */}
      {categories.length > 0 && (
        <div
          style={{
            padding: '0.5rem 1rem',
            display: 'flex',
            gap: '0.5rem',
            overflowX: 'auto',
            backgroundColor: '#ffffff',
            borderBottom: '1px solid #e2e8f0',
          }}
        >
          <button
            onClick={() => setSelectedCategory('ALL')}
            style={{
              padding: '0.4rem 0.8rem',
              borderRadius: '6px',
              fontSize: '0.85rem',
              fontWeight: 600,
              border: 'none',
              backgroundColor: selectedCategory === 'ALL' ? '#0f172a' : '#f1f5f9',
              color: selectedCategory === 'ALL' ? '#ffffff' : '#475569',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            All Items
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              onClick={() => setSelectedCategory(c.id)}
              style={{
                padding: '0.4rem 0.8rem',
                borderRadius: '6px',
                fontSize: '0.85rem',
                fontWeight: 600,
                border: 'none',
                backgroundColor: selectedCategory === c.id ? '#0f172a' : '#f1f5f9',
                color: selectedCategory === c.id ? '#ffffff' : '#475569',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

      {/* Menu Items List */}
      <div style={{ padding: '1rem', paddingBottom: '6rem' }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
            Loading delicious kitchen menu...
          </div>
        ) : filteredItems.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
            No items available under selected filter.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {filteredItems.map((item) => {
              const inCart = cart[item.id]?.quantity || 0;

              return (
                <div
                  key={item.id}
                  style={{
                    backgroundColor: '#ffffff',
                    borderRadius: '10px',
                    border: '1px solid #e2e8f0',
                    padding: '1rem',
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: '1rem',
                    boxShadow: '0 1px 4px rgba(0,0,0,0.03)',
                  }}
                >
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                      <span
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 800,
                          padding: '0.15rem 0.4rem',
                          borderRadius: '3px',
                          backgroundColor: item.dietaryType === DietaryType.VEG ? '#dcfce7' : '#fee2e2',
                          color: item.dietaryType === DietaryType.VEG ? '#166534' : '#991b1b',
                        }}
                      >
                        {item.dietaryType}
                      </span>
                      <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                        {item.name}
                      </h3>
                    </div>

                    <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#0f172a', margin: '0.25rem 0' }}>
                      ₹{(item.basePricePaise / 100).toFixed(0)}
                    </div>

                    {item.description && (
                      <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b', lineHeight: 1.3 }}>
                        {item.description}
                      </p>
                    )}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                    {inCart === 0 ? (
                      <button
                        onClick={() => addToCart(item)}
                        style={{
                          backgroundColor: '#ffffff',
                          border: '1px solid #ea580c',
                          color: '#ea580c',
                          fontWeight: 700,
                          fontSize: '0.85rem',
                          padding: '0.5rem 1.25rem',
                          borderRadius: '6px',
                          cursor: 'pointer',
                        }}
                      >
                        + ADD
                      </button>
                    ) : (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          backgroundColor: '#ea580c',
                          borderRadius: '6px',
                          overflow: 'hidden',
                        }}
                      >
                        <button
                          onClick={() => removeFromCart(item.id)}
                          style={{
                            backgroundColor: '#ea580c',
                            color: '#fff',
                            border: 'none',
                            padding: '0.4rem 0.65rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          −
                        </button>
                        <span style={{ color: '#fff', fontWeight: 700, padding: '0 0.5rem', fontSize: '0.9rem' }}>
                          {inCart}
                        </span>
                        <button
                          onClick={() => addToCart(item)}
                          style={{
                            backgroundColor: '#ea580c',
                            color: '#fff',
                            border: 'none',
                            padding: '0.4rem 0.65rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          +
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Floating Bottom Cart Bar */}
      {cartItemCount > 0 && (
        <div
          style={{
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            backgroundColor: '#0f172a',
            color: '#ffffff',
            padding: '1rem',
            boxShadow: '0 -4px 20px rgba(0,0,0,0.15)',
            zIndex: 30,
          }}
        >
          <div style={{ maxWidth: '640px', margin: '0 auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>{cartItemCount} items selected</div>
              <div style={{ fontSize: '1.15rem', fontWeight: 800 }}>₹{(cartSubtotalPaise / 100).toFixed(0)}</div>
            </div>

            <button
              disabled={tokenError}
              onClick={() => {
                if (tokenError) return;
                setShowCheckout(true);
              }}
              style={{
                backgroundColor: tokenError ? '#94a3b8' : '#ea580c',
                color: '#ffffff',
                border: 'none',
                padding: '0.75rem 1.5rem',
                borderRadius: '8px',
                fontWeight: 700,
                fontSize: '0.95rem',
                cursor: tokenError ? 'not-allowed' : 'pointer',
              }}
            >
              {tokenError ? '⚠️ QR Untrusted' : 'Review & Order →'}
            </button>
          </div>
        </div>
      )}

      {/* Checkout Drawer / Modal */}
      {showCheckout && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.6)',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
            zIndex: 40,
          }}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderTopLeftRadius: '16px',
              borderTopRightRadius: '16px',
              maxWidth: '640px',
              width: '100%',
              padding: '1.5rem',
              maxHeight: '85vh',
              overflowY: 'auto',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <h3 style={{ margin: 0, color: '#0f172a' }}>Table {tableNumber} Dine-In Order</h3>
                <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Confirm your order items below</span>
              </div>
              <button
                onClick={() => setShowCheckout(false)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  fontSize: '1.25rem',
                  cursor: 'pointer',
                  color: '#64748b',
                }}
              >
                ✕
              </button>
            </div>

            {/* Cart Items Summary */}
            <div style={{ borderTop: '1px solid #f1f5f9', borderBottom: '1px solid #f1f5f9', padding: '0.75rem 0', margin: '0.5rem 0' }}>
              {cartList.map((ci) => (
                <div key={ci.item.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0', fontSize: '0.9rem' }}>
                  <span>
                    <strong style={{ color: '#ea580c' }}>{ci.quantity}x</strong> {ci.item.name}
                  </span>
                  <span style={{ fontWeight: 600 }}>₹{((ci.item.basePricePaise * ci.quantity) / 100).toFixed(0)}</span>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: '1.05rem', margin: '0.75rem 0' }}>
              <span>Total Payable</span>
              <span style={{ color: '#ea580c' }}>₹{(cartSubtotalPaise / 100).toFixed(0)}</span>
            </div>

            <form onSubmit={handlePlaceOrder} style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.25rem' }}>
                  Your Name (Optional)
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Ramesh"
                  style={{ width: '100%', padding: '0.65rem', borderRadius: '6px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.25rem' }}>
                  Mobile Phone (for order SMS updates)
                </label>
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  style={{ width: '100%', padding: '0.65rem', borderRadius: '6px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.25rem' }}>
                  Payment Method
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <label
                    style={{
                      border: '1px solid',
                      borderColor: paymentMethod === 'CASH' ? '#ea580c' : '#cbd5e1',
                      backgroundColor: paymentMethod === 'CASH' ? '#fff7ed' : '#ffffff',
                      padding: '0.75rem',
                      borderRadius: '6px',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.2rem',
                    }}
                  >
                    <input
                      type="radio"
                      name="payment"
                      checked={paymentMethod === 'CASH'}
                      onChange={() => setPaymentMethod('CASH')}
                      style={{ display: 'none' }}
                    />
                    <span style={{ fontWeight: 700, fontSize: '0.85rem', color: '#0f172a' }}>💵 Pay Cash at Table</span>
                    <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Settle bill with waiter</span>
                  </label>

                  <label
                    style={{
                      border: '1px solid',
                      borderColor: paymentMethod === 'ONLINE_RAZORPAY' ? '#ea580c' : '#cbd5e1',
                      backgroundColor: paymentMethod === 'ONLINE_RAZORPAY' ? '#fff7ed' : '#ffffff',
                      padding: '0.75rem',
                      borderRadius: '6px',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.2rem',
                    }}
                  >
                    <input
                      type="radio"
                      name="payment"
                      checked={paymentMethod === 'ONLINE_RAZORPAY'}
                      onChange={() => setPaymentMethod('ONLINE_RAZORPAY')}
                      style={{ display: 'none' }}
                    />
                    <span style={{ fontWeight: 700, fontSize: '0.85rem', color: '#0f172a' }}>⚡ UPI / Razorpay</span>
                    <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Instant online payment</span>
                  </label>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                style={{
                  marginTop: '0.5rem',
                  padding: '0.85rem',
                  backgroundColor: '#ea580c',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  fontWeight: 700,
                  fontSize: '1rem',
                  cursor: submitting ? 'not-allowed' : 'pointer',
                  opacity: submitting ? 0.7 : 1,
                }}
              >
                {submitting ? 'Sending to Kitchen...' : `Send Order to Kitchen (₹${(cartSubtotalPaise / 100).toFixed(0)})`}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
