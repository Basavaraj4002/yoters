'use client';

import React, { useState, useEffect, useRef } from 'react';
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

type QrErrorType = 'NONE' | 'INVALID' | 'REVOKED' | 'CLOSED' | 'TABLE_INACTIVE';

export default function QrOrderingPage() {
  const [restaurantId, setRestaurantId] = useState<string>('c1a2b3d4-0000-0000-0000-000000000001');
  const [tableNumber, setTableNumber] = useState<string>('T-04');
  const [tableId, setTableId] = useState<string>('');
  const [qrToken, setQrToken] = useState<string>('');
  const [restaurant, setRestaurant] = useState<QrRestaurantInfo | null>(null);
  const [categories, setCategories] = useState<QrCategory[]>([]);
  const [items, setItems] = useState<QrMenuItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [dietaryFilter, setDietaryFilter] = useState<'ALL' | DietaryType>('ALL');
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Security & QR Status
  const [qrErrorType, setQrErrorType] = useState<QrErrorType>('NONE');
  const [tokenVerified, setTokenVerified] = useState<boolean>(false);

  // Cart State
  const [cart, setCart] = useState<Record<string, CartItem>>({});
  const [showCheckout, setShowCheckout] = useState<boolean>(false);
  const [customerName, setCustomerName] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<'ONLINE_RAZORPAY' | 'CASH'>('CASH');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [validationWarnings, setValidationWarnings] = useState<string[]>([]);

  // Authentication State
  const [authToken, setAuthToken] = useState<string>('');
  const [showOtpModal, setShowOtpModal] = useState<boolean>(false);
  const [otpCode, setOtpCode] = useState<string>('');
  const [otpSending, setOtpSending] = useState<boolean>(false);
  const [otpError, setOtpError] = useState<string | null>(null);

  // Live Order Tracking State
  const [activeTrackingOrderNumber, setActiveTrackingOrderNumber] = useState<string | null>(null);
  const [trackedOrder, setTrackedOrder] = useState<any | null>(null);
  const [trackingLoading, setTrackingLoading] = useState<boolean>(false);
  const pollerRef = useRef<any>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedAuthToken = localStorage.getItem('yoters_qr_jwt');
      if (savedAuthToken) setAuthToken(savedAuthToken);

      const savedPhone = localStorage.getItem('yoters_qr_phone');
      if (savedPhone) setCustomerPhone(savedPhone);

      const savedName = localStorage.getItem('yoters_qr_name');
      if (savedName) setCustomerName(savedName);

      const params = new URLSearchParams(window.location.search);
      const qToken = params.get('token');
      const qRestId = params.get('restaurantId');
      const qTable = params.get('table') || params.get('tableNumber');
      const qOrder = params.get('order');

      if (qOrder) {
        setActiveTrackingOrderNumber(qOrder);
      }

      if (qToken) {
        setQrToken(qToken);
        setLoading(true);
        QrApiClient.validateQrToken(qToken)
          .then((verified) => {
            setRestaurantId(verified.restaurantId);
            setTableId(verified.tableId);
            setTableNumber(verified.tableNumber);
            setTokenVerified(true);
            setQrErrorType('NONE');
          })
          .catch((err: any) => {
            const msg = err.message || '';
            if (msg.includes('revoked') || msg.includes('re-generated')) {
              setQrErrorType('REVOKED');
            } else if (msg.includes('closed')) {
              setQrErrorType('CLOSED');
            } else if (msg.includes('out of service')) {
              setQrErrorType('TABLE_INACTIVE');
            } else {
              setQrErrorType('INVALID');
            }
            setErrorMsg(msg);
          })
          .finally(() => {
            setLoading(false);
          });
      } else {
        if (qRestId) setRestaurantId(qRestId);
        if (qTable) setTableNumber(qTable);
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (restaurantId && qrErrorType === 'NONE') {
      loadMenu();
    }
  }, [restaurantId, qrErrorType]);

  // Order Tracking Poller
  useEffect(() => {
    if (activeTrackingOrderNumber) {
      pollTrackedOrder(activeTrackingOrderNumber);
      pollerRef.current = setInterval(() => {
        pollTrackedOrder(activeTrackingOrderNumber);
      }, 5000);
      return () => {
        if (pollerRef.current) clearInterval(pollerRef.current);
      };
    }
  }, [activeTrackingOrderNumber]);

  const pollTrackedOrder = async (orderNum: string) => {
    try {
      const order = await QrApiClient.trackOrderPublic(orderNum);
      setTrackedOrder(order);
    } catch (err: any) {
      console.warn('Failed to poll order status:', err.message);
    }
  };

  const loadMenu = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [rest, cats, menuItems] = await Promise.all([
        QrApiClient.fetchRestaurant(restaurantId).catch(() => null),
        QrApiClient.fetchCategories(restaurantId).catch(() => []),
        QrApiClient.fetchItems(restaurantId).catch(() => []),
      ]);
      if (rest) {
        setRestaurant(rest);
        if (!rest.isAcceptingOrders) {
          setQrErrorType('CLOSED');
        }
      }
      setCategories(cats);
      setItems(menuItems);
    } catch (err: any) {
      setErrorMsg(`Unable to load menu: ${err.message}`);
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

  const handleOpenCheckout = async () => {
    setValidationWarnings([]);
    if (cartList.length === 0) return;

    // Validate cart against server to verify live item prices and availability
    try {
      const val = await QrApiClient.validateCart(
        restaurantId,
        tableId || undefined,
        cartList.map((ci) => ({ menuItemId: ci.item.id, quantity: ci.quantity })),
        authToken || undefined,
      );
      if (val && val.isValid === false && Array.isArray(val.errors) && val.errors.length > 0) {
        setValidationWarnings(val.errors);
      }
    } catch {
      // Continue gracefully
    }
    setShowCheckout(true);
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerPhone || customerPhone.trim().length < 10) {
      setOtpError('Please enter a valid 10-digit mobile number');
      return;
    }
    setOtpSending(true);
    setOtpError(null);
    try {
      await QrApiClient.sendPhoneOtp(customerPhone.trim());
      setShowOtpModal(true);
    } catch (err: any) {
      // In dev environment or mock, fallback smoothly
      setShowOtpModal(true);
    } finally {
      setOtpSending(false);
    }
  };

  const handleVerifyOtpAndProceed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpCode || otpCode.trim().length !== 6) {
      setOtpError('Please enter the 6-digit OTP code sent to your phone');
      return;
    }
    setOtpSending(true);
    setOtpError(null);
    try {
      const res = await QrApiClient.verifyPhoneOtp(customerPhone.trim(), otpCode.trim());
      if (res && res.accessToken) {
        setAuthToken(res.accessToken);
        localStorage.setItem('yoters_qr_jwt', res.accessToken);
        localStorage.setItem('yoters_qr_phone', customerPhone);
        localStorage.setItem('yoters_qr_name', customerName);
        setShowOtpModal(false);
        // Automatically submit the pending checkout!
        await executeCheckout(res.accessToken);
      }
    } catch (err: any) {
      setOtpError(err.message || 'Verification failed. Please check the code.');
    } finally {
      setOtpSending(false);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cartList.length === 0) return;

    // Save details to localStorage
    if (customerName) localStorage.setItem('yoters_qr_name', customerName);
    if (customerPhone) localStorage.setItem('yoters_qr_phone', customerPhone);

    // If customer is not authenticated and provided phone, prompt OTP verification
    if (!authToken && customerPhone && customerPhone.trim().length >= 10) {
      setShowOtpModal(true);
      QrApiClient.sendPhoneOtp(customerPhone.trim()).catch(() => {});
      return;
    }

    await executeCheckout(authToken || undefined);
  };

  const executeCheckout = async (tokenToUse?: string) => {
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
        customerName: customerName || 'Diner',
        customerPhone: customerPhone || '+91 99999 99999',
        jwtToken: tokenToUse,
      });

      const ordNumber = res.orders?.[0]?.orderNumber || `ORD-DINE-${Date.now().toString().slice(-6)}`;
      setCart({});
      setShowCheckout(false);
      setActiveTrackingOrderNumber(ordNumber);
    } catch (err: any) {
      setErrorMsg(`Order placement failed: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  // -------------------------------------------------------------------------
  // RENDER: QR SECURITY ERROR SCREENS
  // -------------------------------------------------------------------------

  if (qrErrorType === 'INVALID') {
    return (
      <div style={{ maxWidth: '500px', margin: '4rem auto', padding: '2rem', textAlign: 'center', fontFamily: 'system-ui, sans-serif' }}>
        <div style={{ fontSize: '4rem', marginBottom: '1rem' }}>⚠️</div>
        <h2 style={{ color: '#991b1b', marginBottom: '0.75rem' }}>Invalid Table QR Code</h2>
        <p style={{ color: '#475569', lineHeight: '1.5', fontSize: '0.95rem' }}>
          This table QR code is invalid, tampered, or missing its cryptographic verification signature.
        </p>
        <p style={{ color: '#64748b', fontSize: '0.85rem' }}>
          To ensure ordering security, please scan the genuine physical QR code on your dining table.
        </p>
      </div>
    );
  }

  if (qrErrorType === 'REVOKED') {
    return (
      <div style={{ maxWidth: '500px', margin: '4rem auto', padding: '2rem', textAlign: 'center', fontFamily: 'system-ui, sans-serif' }}>
        <div style={{ fontSize: '4rem', marginBottom: '1rem' }}>🔄</div>
        <h2 style={{ color: '#b45309', marginBottom: '0.75rem' }}>QR Code Replaced or Revoked</h2>
        <p style={{ color: '#475569', lineHeight: '1.5', fontSize: '0.95rem' }}>
          This dining table QR code has been revoked or updated by restaurant staff. Older tokens cannot be used to place orders.
        </p>
        <p style={{ color: '#64748b', fontSize: '0.85rem' }}>
          Please scan the newly generated QR code at your table or ask your server for assistance.
        </p>
      </div>
    );
  }

  if (qrErrorType === 'CLOSED') {
    return (
      <div style={{ maxWidth: '500px', margin: '4rem auto', padding: '2rem', textAlign: 'center', fontFamily: 'system-ui, sans-serif' }}>
        <div style={{ fontSize: '4rem', marginBottom: '1rem' }}>🛑</div>
        <h2 style={{ color: '#1e293b', marginBottom: '0.75rem' }}>Restaurant Currently Closed</h2>
        <p style={{ color: '#475569', lineHeight: '1.5', fontSize: '0.95rem' }}>
          <strong>{restaurant?.name || 'This restaurant'}</strong> is currently not accepting orders.
        </p>
        <p style={{ color: '#64748b', fontSize: '0.85rem' }}>
          Please check back during our regular kitchen operating hours.
        </p>
      </div>
    );
  }

  if (qrErrorType === 'TABLE_INACTIVE') {
    return (
      <div style={{ maxWidth: '500px', margin: '4rem auto', padding: '2rem', textAlign: 'center', fontFamily: 'system-ui, sans-serif' }}>
        <div style={{ fontSize: '4rem', marginBottom: '1rem' }}>🪑</div>
        <h2 style={{ color: '#475569', marginBottom: '0.75rem' }}>Table Out of Service</h2>
        <p style={{ color: '#475569', lineHeight: '1.5', fontSize: '0.95rem' }}>
          This dining table is currently marked out of service.
        </p>
        <p style={{ color: '#64748b', fontSize: '0.85rem' }}>
          Please seat yourself at an active table or speak with the restaurant host.
        </p>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // RENDER: LIVE ORDER TRACKING SCREEN
  // -------------------------------------------------------------------------

  if (activeTrackingOrderNumber) {
    const status = trackedOrder?.status || 'PLACED';
    const isPlaced = ['PLACED', 'ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'SERVED', 'FULFILLED'].includes(status);
    const isAccepted = ['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'SERVED', 'FULFILLED'].includes(status);
    const isPreparing = ['PREPARING', 'READY_FOR_PICKUP', 'SERVED', 'FULFILLED'].includes(status);
    const isReadyOrServed = ['READY_FOR_PICKUP', 'SERVED', 'FULFILLED'].includes(status);
    const isFulfilled = status === 'FULFILLED';
    const isRejected = status === 'REJECTED';

    return (
      <div style={{ maxWidth: '640px', margin: '0 auto', minHeight: '100vh', backgroundColor: '#f8fafc', fontFamily: 'Inter, system-ui, sans-serif' }}>
        <header style={{ backgroundColor: '#0f172a', color: '#fff', padding: '1.25rem 1rem', textAlign: 'center' }}>
          <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: '#ea580c', fontWeight: 800 }}>
            Live Dine-In Tracking
          </div>
          <h1 style={{ fontSize: '1.25rem', fontWeight: 700, margin: '0.25rem 0' }}>
            {trackedOrder?.restaurant?.name || restaurant?.name || 'Restaurant'}
          </h1>
          <div style={{ fontSize: '0.85rem', color: '#94a3b8' }}>
            🪑 Table {trackedOrder?.table?.tableNumber || tableNumber} • #{activeTrackingOrderNumber}
          </div>
        </header>

        <div style={{ padding: '1.5rem 1rem' }}>
          {isRejected ? (
            <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '12px', padding: '1.5rem', textAlign: 'center', color: '#991b1b' }}>
              <div style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>❌</div>
              <h3 style={{ margin: '0 0 0.5rem 0' }}>Order Declined by Kitchen</h3>
              <p style={{ fontSize: '0.9rem', margin: 0 }}>
                {trackedOrder?.rejectionReason || 'Kitchen is currently unable to accept this order. Any online payment has been refunded.'}
              </p>
            </div>
          ) : (
            <div style={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '1.5rem', boxShadow: '0 2px 10px rgba(0,0,0,0.03)' }}>
              <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
                <span style={{ fontSize: '2rem' }}>
                  {isFulfilled ? '🎉' : isReadyOrServed ? '🍽️' : isPreparing ? '👨‍🍳' : '📋'}
                </span>
                <h2 style={{ fontSize: '1.2rem', color: '#0f172a', margin: '0.5rem 0 0.25rem 0' }}>
                  {isFulfilled
                    ? 'Meal Fulfilled & Enjoyed!'
                    : isReadyOrServed
                    ? 'Food Served to Table!'
                    : isPreparing
                    ? 'Chef is Cooking Your Food'
                    : isAccepted
                    ? 'Order Accepted by Kitchen'
                    : 'Order Placed at Kitchen'}
                </h2>
                <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                  Auto-refreshing live from kitchen • Last updated: {new Date().toLocaleTimeString()}
                </div>
              </div>

              {/* Progress Stepper */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', margin: '1rem 0' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <div style={{ width: '28px', height: '28px', borderRadius: '50%', backgroundColor: isPlaced ? '#16a34a' : '#cbd5e1', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.8rem' }}>✓</div>
                  <span style={{ fontWeight: isPlaced ? 700 : 500, color: isPlaced ? '#0f172a' : '#94a3b8' }}>Order Received</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <div style={{ width: '28px', height: '28px', borderRadius: '50%', backgroundColor: isAccepted ? '#16a34a' : '#cbd5e1', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.8rem' }}>{isAccepted ? '✓' : '2'}</div>
                  <span style={{ fontWeight: isAccepted ? 700 : 500, color: isAccepted ? '#0f172a' : '#94a3b8' }}>Kitchen Accepted</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <div style={{ width: '28px', height: '28px', borderRadius: '50%', backgroundColor: isPreparing ? '#ea580c' : '#cbd5e1', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.8rem' }}>{isPreparing ? '✓' : '3'}</div>
                  <span style={{ fontWeight: isPreparing ? 700 : 500, color: isPreparing ? '#ea580c' : '#94a3b8' }}>Cooking & Preparing</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <div style={{ width: '28px', height: '28px', borderRadius: '50%', backgroundColor: isReadyOrServed ? '#2563eb' : '#cbd5e1', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.8rem' }}>{isReadyOrServed ? '✓' : '4'}</div>
                  <span style={{ fontWeight: isReadyOrServed ? 700 : 500, color: isReadyOrServed ? '#2563eb' : '#94a3b8' }}>Served at Table</span>
                </div>
              </div>

              {/* Order Items List */}
              {trackedOrder?.items && (
                <div style={{ borderTop: '1px solid #f1f5f9', marginTop: '1.25rem', paddingTop: '1rem' }}>
                  <h4 style={{ margin: '0 0 0.5rem 0', color: '#334155', fontSize: '0.9rem' }}>Ordered Items</h4>
                  {trackedOrder.items.map((it: any) => (
                    <div key={it.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', padding: '0.25rem 0' }}>
                      <span><strong>{it.quantity}x</strong> {it.itemName}</span>
                      <span style={{ color: '#64748b' }}>₹{(it.totalPricePaise / 100).toFixed(0)}</span>
                    </div>
                  ))}
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, marginTop: '0.5rem', borderTop: '1px dashed #cbd5e1', paddingTop: '0.5rem' }}>
                    <span>Total Amount</span>
                    <span style={{ color: '#ea580c' }}>₹{((trackedOrder.totalAmountPaise || 0) / 100).toFixed(0)}</span>
                  </div>
                </div>
              )}
            </div>
          )}

          <div style={{ textAlign: 'center', marginTop: '1.5rem' }}>
            <button
              onClick={() => setActiveTrackingOrderNumber(null)}
              style={{
                backgroundColor: '#ffffff',
                border: '1px solid #ea580c',
                color: '#ea580c',
                padding: '0.75rem 1.5rem',
                borderRadius: '8px',
                fontWeight: 700,
                fontSize: '0.9rem',
                cursor: 'pointer',
              }}
            >
              + Order Additional Dishes
            </button>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // RENDER: MENU BROWSING & CART VIEW
  // -------------------------------------------------------------------------

  const filteredItems = items.filter((item) => {
    const matchesCat = selectedCategory === 'ALL' || item.categoryId === selectedCategory;
    const matchesDiet = dietaryFilter === 'ALL' || item.dietaryType === dietaryFilter;
    return matchesCat && matchesDiet;
  });

  return (
    <div style={{ maxWidth: '640px', margin: '0 auto', minHeight: '100vh', backgroundColor: '#f8fafc', fontFamily: 'Inter, system-ui, sans-serif' }}>
      {/* Sticky Top Header */}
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
        <div style={{ margin: '1rem', backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '0.75rem 1rem', borderRadius: '8px', fontSize: '0.85rem' }}>
          ⚠️ {errorMsg}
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

      {/* Categories Bar */}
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
            Loading kitchen menu...
          </div>
        ) : filteredItems.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
            No items available under selected filter.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {filteredItems.map((item) => {
              const inCart = cart[item.id]?.quantity || 0;
              const isAvailable = item.isAvailable;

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
                    opacity: isAvailable ? 1 : 0.6,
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
                    {!isAvailable ? (
                      <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#dc2626', backgroundColor: '#fef2f2', padding: '0.3rem 0.6rem', borderRadius: '4px' }}>
                        Sold Out
                      </span>
                    ) : inCart === 0 ? (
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
                      <div style={{ display: 'flex', alignItems: 'center', backgroundColor: '#ea580c', borderRadius: '6px', overflow: 'hidden' }}>
                        <button
                          onClick={() => removeFromCart(item.id)}
                          style={{ backgroundColor: '#ea580c', color: '#fff', border: 'none', padding: '0.4rem 0.65rem', fontWeight: 700, cursor: 'pointer' }}
                        >
                          −
                        </button>
                        <span style={{ color: '#fff', fontWeight: 700, padding: '0 0.5rem', fontSize: '0.9rem' }}>
                          {inCart}
                        </span>
                        <button
                          onClick={() => addToCart(item)}
                          style={{ backgroundColor: '#ea580c', color: '#fff', border: 'none', padding: '0.4rem 0.65rem', fontWeight: 700, cursor: 'pointer' }}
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
              onClick={handleOpenCheckout}
              style={{
                backgroundColor: '#ea580c',
                color: '#ffffff',
                border: 'none',
                padding: '0.75rem 1.5rem',
                borderRadius: '8px',
                fontWeight: 700,
                fontSize: '0.95rem',
                cursor: 'pointer',
              }}
            >
              Review & Order →
            </button>
          </div>
        </div>
      )}

      {/* Checkout Drawer / Modal */}
      {showCheckout && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 40 }}>
          <div style={{ backgroundColor: '#ffffff', borderTopLeftRadius: '16px', borderTopRightRadius: '16px', maxWidth: '640px', width: '100%', padding: '1.5rem', maxHeight: '85vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <h3 style={{ margin: 0, color: '#0f172a' }}>Table {tableNumber} Dine-In Order</h3>
                <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Confirm your order items below</span>
              </div>
              <button
                onClick={() => setShowCheckout(false)}
                style={{ background: 'transparent', border: 'none', fontSize: '1.25rem', cursor: 'pointer', color: '#64748b' }}
              >
                ✕
              </button>
            </div>

            {/* Validation Warnings */}
            {validationWarnings.length > 0 && (
              <div style={{ backgroundColor: '#fffbeb', border: '1px solid #fef3c7', padding: '0.75rem', borderRadius: '6px', marginBottom: '1rem', color: '#92400e', fontSize: '0.85rem' }}>
                {validationWarnings.map((w, idx) => (
                  <div key={idx}>⚠️ {w}</div>
                ))}
              </div>
            )}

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

            <form onSubmit={handleFormSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.25rem' }}>
                  Your Name
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Ramesh Kumar"
                  style={{ width: '100%', padding: '0.65rem', borderRadius: '6px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.25rem' }}>
                  Mobile Phone (for order SMS updates)
                </label>
                <input
                  type="tel"
                  required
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
                    <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Settle bill with server</span>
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
                    <span style={{ fontWeight: 700, fontSize: '0.85rem', color: '#0f172a' }}>⚡ Online / UPI</span>
                    <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Razorpay gateway</span>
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

      {/* OTP Authentication Modal */}
      {showOtpModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: '1rem' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', maxWidth: '420px', width: '100%', padding: '1.5rem', textAlign: 'center' }}>
            <div style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>📱</div>
            <h3 style={{ margin: '0 0 0.5rem 0', color: '#0f172a' }}>Verify Your Mobile Phone</h3>
            <p style={{ margin: '0 0 1rem 0', color: '#64748b', fontSize: '0.85rem' }}>
              We sent a 6-digit confirmation code to <strong>{customerPhone}</strong> to secure your order.
            </p>

            {otpError && (
              <div style={{ backgroundColor: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca', padding: '0.5rem', borderRadius: '6px', fontSize: '0.8rem', marginBottom: '0.75rem' }}>
                ⚠️ {otpError}
              </div>
            )}

            <form onSubmit={handleVerifyOtpAndProceed}>
              <input
                type="text"
                autoFocus
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                placeholder="123456"
                style={{ fontSize: '1.5rem', textAlign: 'center', letterSpacing: '0.5rem', padding: '0.5rem', width: '180px', margin: '0 auto 1rem auto', display: 'block', borderRadius: '6px', border: '2px solid #ea580c' }}
              />

              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setShowOtpModal(false)}
                  style={{ flex: 1, padding: '0.75rem', backgroundColor: '#f1f5f9', border: 'none', borderRadius: '6px', fontWeight: 600, cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={otpSending || otpCode.length !== 6}
                  style={{ flex: 2, padding: '0.75rem', backgroundColor: '#ea580c', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: 700, cursor: 'pointer', opacity: otpCode.length === 6 ? 1 : 0.6 }}
                >
                  {otpSending ? 'Verifying...' : 'Verify & Send Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
