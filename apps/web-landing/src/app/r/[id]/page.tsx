'use client';

import React, { Suspense, useEffect, useMemo, useState, useCallback } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  Search,
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  X,
  Clock,
  CheckCircle2,
  ChefHat,
  Utensils,
  Truck,
  BellRing,
  Receipt,
  Ticket,
  Tag,
  ChevronRight,
  MapPin,
  Loader2,
  AlertTriangle,
  QrCode,
  Sparkles,
  CreditCard,
  Banknote,
} from 'lucide-react';

function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if ((window as any).Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean((window as any).Razorpay)));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL || '/api/v1';

interface MenuItemData {
  id: string;
  name: string;
  description?: string | null;
  basePricePaise: number;
  dietaryType: string;
  imageUrl?: string | null;
  images?: Array<{ url?: string | null; imageUrl?: string | null }>;
  isAvailable: boolean;
}

const FALLBACK_DISH_IMAGES: Array<[RegExp, string]> = [
  [/biryani|pulao|kushka/i, 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=400&q=80'],
  [/pizza|margherita|pepperoni/i, 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=400&q=80'],
  [/burger|wings|fries/i, 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=400&q=80'],
  [/dosa|idli|vada|uttapam/i, 'https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&w=400&q=80'],
  [/coffee|latte|chai|tea|espresso/i, 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=400&q=80'],
  [/fried rice|noodles|manchurian|schezwan|chilli/i, 'https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=400&q=80'],
  [/roll|kathi|shawarma|wrap/i, 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?auto=format&fit=crop&w=400&q=80'],
  [/paneer|masala|curry|butter|dal|tikka/i, 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=400&q=80'],
];

const DEFAULT_DISH_IMAGE =
  'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=400&q=80';

function resolveDishImage(item: MenuItemData): string {
  const direct =
    item.imageUrl || item.images?.[0]?.url || item.images?.[0]?.imageUrl;
  if (direct && direct.trim().length > 0) return direct;
  for (const [pattern, url] of FALLBACK_DISH_IMAGES) {
    if (pattern.test(item.name)) return url;
  }
  return DEFAULT_DISH_IMAGE;
}

interface MenuCategoryData {
  id: string;
  name: string;
  items: MenuItemData[];
}

interface RestaurantData {
  id: string;
  name: string;
  slug: string;
  addressLine1?: string;
  city?: string;
  isAcceptingOrders?: boolean;
  isDeliveryEnabled?: boolean;
  isDineInEnabled?: boolean;
  isTakeawayEnabled?: boolean;
  labels?: string[];
}

interface CartEntry {
  item: MenuItemData;
  quantity: number;
}

interface TrackedOrder {
  id: string;
  orderNumber: string;
  status: string;
  fulfilmentType: string;
  totalAmountPaise: number;
  pickupCode?: string | null;
  estimatedReadyAt?: string | null;
  createdAt: string;
}

const LABEL_COLORS: Record<string, string> = {
  bar: 'bg-purple-100 text-purple-700 border-purple-200',
  resto: 'bg-rose-100 text-rose-700 border-rose-200',
  chinese: 'bg-amber-100 text-amber-800 border-amber-200',
  'cloud kitchen': 'bg-sky-100 text-sky-700 border-sky-200',
  cafe: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  'pure veg': 'bg-green-100 text-green-700 border-green-200',
  biryani: 'bg-orange-100 text-orange-700 border-orange-200',
  'fast food': 'bg-indigo-100 text-indigo-700 border-indigo-200',
};

function DietaryIcon({ type }: { type: string }) {
  const upper = (type || '').toUpperCase();
  if (upper === 'VEG' || upper === 'VEGAN') {
    return (
      <span className="inline-flex items-center justify-center w-4 h-4 rounded border border-emerald-600 bg-white shrink-0">
        <span className="w-2 h-2 rounded-full bg-emerald-600" />
      </span>
    );
  }
  if (upper === 'EGG') {
    return (
      <span className="inline-flex items-center justify-center w-4 h-4 rounded border border-amber-500 bg-white shrink-0">
        <span className="w-2 h-2 rounded-full bg-amber-500" />
      </span>
    );
  }
  return (
    <span className="inline-flex items-center justify-center w-4 h-4 rounded border border-red-600 bg-white shrink-0">
      <span className="w-0 h-0 border-l-[4px] border-r-[4px] border-b-[7px] border-l-transparent border-r-transparent border-b-red-600" />
    </span>
  );
}

function RestaurantMenuOrderContent() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const restaurantSlugOrId = params?.id || '';

  const tableId = searchParams.get('table') || '';
  const tableNo = searchParams.get('tableNo') || '';
  const qrToken = searchParams.get('token') || '';
  const isQrTableSession = Boolean(tableId && qrToken);

  const [restaurant, setRestaurant] = useState<RestaurantData | null>(null);
  const [categories, setCategories] = useState<MenuCategoryData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [dietFilter, setDietFilter] = useState<'ALL' | 'VEG' | 'EGG' | 'NON_VEG'>('ALL');

  const [cart, setCart] = useState<Record<string, CartEntry>>({});
  const [cartOpen, setCartOpen] = useState(false);

  // Checkout state
  const [fulfilmentType, setFulfilmentType] = useState<'DINE_IN' | 'TAKEAWAY' | 'DELIVERY'>(
    isQrTableSession ? 'DINE_IN' : 'TAKEAWAY',
  );
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [deliveryLine1, setDeliveryLine1] = useState('');
  const [deliveryPin, setDeliveryPin] = useState('560001');
  const [couponCode, setCouponCode] = useState('');
  const [couponDiscountPaise, setCouponDiscountPaise] = useState(0);
  const [couponMessage, setCouponMessage] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'ONLINE_RAZORPAY' | 'CASH'>('ONLINE_RAZORPAY');
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<{ msg: string; isError?: boolean } | null>(null);

  // Active order tracking state
  const [activeOrder, setActiveOrder] = useState<TrackedOrder | null>(null);
  const [trackingOpen, setTrackingOpen] = useState(false);
  const [disclaimerOpen, setDisclaimerOpen] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [alertSending, setAlertSending] = useState(false);

  const notify = useCallback((msg: string, isError = false) => {
    setToast({ msg, isError });
    setTimeout(() => setToast(null), 4000);
  }, []);

  // Load saved guest details
  useEffect(() => {
    if (typeof window === 'undefined') return;
    setGuestName(localStorage.getItem('yoters_web_guest_name') || '');
    setGuestPhone(localStorage.getItem('yoters_web_guest_phone') || '');
  }, []);

  // Live prep timer tick
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Fetch menu
  useEffect(() => {
    if (!restaurantSlugOrId) return;
    let active = true;
    setLoading(true);
    fetch(`${API_BASE}/menu/public/${restaurantSlugOrId}`)
      .then((r) => r.json())
      .then((json) => {
        if (!active) return;
        const payload = json?.data || json;
        if (!payload?.restaurant) {
          throw new Error(json?.message || 'Restaurant menu not found');
        }
        setRestaurant(payload.restaurant);
        setCategories(payload.categories || []);
        if (!isQrTableSession) {
          if (payload.restaurant.isDeliveryEnabled) setFulfilmentType('DELIVERY');
          else if (payload.restaurant.isTakeawayEnabled) setFulfilmentType('TAKEAWAY');
          else if (payload.restaurant.isDineInEnabled) setFulfilmentType('DINE_IN');
        } else {
          setFulfilmentType('DINE_IN');
        }
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load menu');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [restaurantSlugOrId, isQrTableSession]);

  // Independent per-restaurant, per-table cart persistence
  const cartStorageKey = useMemo(() => {
    const rid = restaurant?.id || restaurantSlugOrId;
    return `yoters_web_cart_${rid}_${tableId || 'general'}`;
  }, [restaurant?.id, restaurantSlugOrId, tableId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(cartStorageKey);
      if (raw) setCart(JSON.parse(raw));
      else setCart({});
    } catch {
      setCart({});
    }
  }, [cartStorageKey]);

  const updateCart = useCallback(
    (updater: (prev: Record<string, CartEntry>) => Record<string, CartEntry>) => {
      setCart((prev) => {
        const next = updater(prev);
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem(cartStorageKey, JSON.stringify(next));
          } catch {
            // ignore
          }
        }
        return next;
      });
    },
    [cartStorageKey],
  );

  const addItem = (item: MenuItemData) => {
    updateCart((prev) => {
      const existing = prev[item.id];
      return {
        ...prev,
        [item.id]: { item, quantity: (existing?.quantity || 0) + 1 },
      };
    });
  };

  const decrementItem = (itemId: string) => {
    updateCart((prev) => {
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

  const cartEntries = Object.values(cart);
  const totalCount = cartEntries.reduce((s, e) => s + e.quantity, 0);
  const subtotalPaise = cartEntries.reduce(
    (s, e) => s + e.item.basePricePaise * e.quantity,
    0,
  );
  const payablePaise = Math.max(0, subtotalPaise - couponDiscountPaise);

  // Poll active order status
  useEffect(() => {
    if (!activeOrder?.id) return;
    const token = localStorage.getItem('yoters_web_token') || '';
    const poll = async () => {
      try {
        const res = await fetch(`${API_BASE}/orders/${activeOrder.id}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const json = await res.json();
        const data = json?.data || json;
        if (data?.id) setActiveOrder(data);
      } catch {
        // ignore
      }
    };
    const id = setInterval(poll, 5000);
    return () => clearInterval(id);
  }, [activeOrder?.id]);

  const handleApplyCoupon = async () => {
    if (!couponCode.trim()) return;
    try {
      const token = localStorage.getItem('yoters_web_token') || '';
      const res = await fetch(`${API_BASE}/checkout/apply-coupon`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ code: couponCode.trim(), subtotalPaise }),
      });
      const json = await res.json();
      const data = json?.data || json;
      if (!res.ok) throw new Error(json?.message || 'Invalid coupon');
      setCouponDiscountPaise(Number(data.discountPaise || 0));
      setCouponMessage(
        `Applied ${couponCode.trim().toUpperCase()} — Saved ₹${((data.discountPaise || 0) / 100).toFixed(0)}`,
      );
    } catch (err: any) {
      setCouponDiscountPaise(0);
      setCouponMessage(err.message || 'Coupon not valid (login/place order first if required)');
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurant || cartEntries.length === 0) return;
    if (!guestName.trim() || guestPhone.replace(/\D/g, '').length < 10) {
      notify('Please enter your name and 10-digit phone number', true);
      return;
    }

    setSubmitting(true);
    try {
      // 1. Obtain/resume guest customer session JWT
      const authRes = await fetch(`${API_BASE}/auth/guest-session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: guestName.trim(), phone: guestPhone.trim() }),
      });
      const authJson = await authRes.json();
      if (!authRes.ok) {
        throw new Error(authJson?.message || 'Could not start customer session');
      }
      const authData = authJson?.data || authJson;
      const accessToken = authData.accessToken;
      localStorage.setItem('yoters_web_token', accessToken);
      localStorage.setItem('yoters_web_guest_name', guestName.trim());
      localStorage.setItem('yoters_web_guest_phone', guestPhone.trim());

      // 2. If DELIVERY, save address first
      let addressId: string | undefined;
      if (fulfilmentType === 'DELIVERY') {
        if (!deliveryLine1.trim()) {
          throw new Error('Please enter your delivery street address');
        }
        const addrRes = await fetch(`${API_BASE}/users/me/addresses`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            label: 'Home',
            addressLine1: deliveryLine1.trim(),
            city: restaurant.city || 'Bengaluru',
            state: 'Karnataka',
            postalCode: deliveryPin.trim() || '560001',
            isDefault: true,
          }),
        });
        const addrJson = await addrRes.json();
        if (!addrRes.ok) throw new Error(addrJson?.message || 'Failed to save delivery address');
        addressId = (addrJson?.data || addrJson).id;
      }

      // 3. Submit checkout
      const checkoutRes = await fetch(`${API_BASE}/checkout/create`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
          'x-idempotency-key': `web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        },
        body: JSON.stringify({
          channel: isQrTableSession ? 'QR_WEB' : 'DIRECT_API',
          paymentMethod,
          ...(couponCode.trim() && couponDiscountPaise > 0 ? { couponCode: couponCode.trim() } : {}),
          childOrders: [
            {
              restaurantId: restaurant.id,
              fulfilmentType,
              ...(fulfilmentType === 'DINE_IN' && tableId ? { tableId } : {}),
              ...(isQrTableSession && qrToken ? { qrToken } : {}),
              ...(addressId ? { addressId } : {}),
              items: cartEntries.map((entry) => ({
                menuItemId: entry.item.id,
                quantity: entry.quantity,
              })),
            },
          ],
        }),
      });
      const checkoutJson = await checkoutRes.json();
      if (!checkoutRes.ok) {
        throw new Error(checkoutJson?.message || 'Failed to place order');
      }

      const checkoutData = checkoutJson?.data || checkoutJson;
      const checkoutId = checkoutData?.checkoutId || checkoutData?.id;
      const firstChild = checkoutData?.childOrders?.[0] || checkoutData?.orders?.[0];

      if (paymentMethod === 'ONLINE_RAZORPAY') {
        let gatewayOrder = checkoutData?.gatewayOrder;
        if (!gatewayOrder?.gatewayOrderId && checkoutId) {
          const orderRes = await fetch(`${API_BASE}/payments/create-order`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify({ checkoutId }),
          });
          const orderJson = await orderRes.json();
          if (!orderRes.ok) {
            throw new Error(orderJson?.message || 'Failed to initialize Razorpay order');
          }
          gatewayOrder = orderJson?.data || orderJson;
        }

        const keyId = String(gatewayOrder?.keyId || '');
        if (!keyId || keyId.includes('placeholder')) {
          throw new Error(
            'Razorpay API Key ID is not configured yet. Configure it in Admin Dashboard → Finance → Razorpay Keys, or switch to Cash.',
          );
        }

        const scriptReady = await loadRazorpayCheckoutScript();
        if (!scriptReady || !(window as any).Razorpay) {
          throw new Error('Could not load Razorpay Web Checkout SDK.');
        }

        await new Promise<void>((resolve, reject) => {
          const rzp = new (window as any).Razorpay({
            key: keyId,
            amount: gatewayOrder.amountPaise || payablePaise,
            currency: gatewayOrder.currency || 'INR',
            name: 'YOTERS',
            description: `Order #${checkoutData?.checkoutCode || checkoutId}`,
            order_id: gatewayOrder.gatewayOrderId,
            prefill: {
              name: guestName.trim(),
              contact: guestPhone.trim(),
            },
            theme: { color: '#ff334b' },
            modal: {
              ondismiss: () => reject(new Error('Razorpay checkout closed before payment completed.')),
            },
            handler: async (response: any) => {
              try {
                const verifyRes = await fetch(`${API_BASE}/payments/verify`, {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${accessToken}`,
                  },
                  body: JSON.stringify({
                    checkoutId,
                    gatewayOrderId: response.razorpay_order_id || gatewayOrder.gatewayOrderId,
                    gatewayPaymentId: response.razorpay_payment_id,
                    gatewaySignature: response.razorpay_signature,
                  }),
                });
                const verifyJson = await verifyRes.json();
                if (!verifyRes.ok) {
                  reject(new Error(verifyJson?.message || 'Payment signature verification failed'));
                  return;
                }
                resolve();
              } catch (verifyErr: any) {
                reject(verifyErr);
              }
            },
          });
          rzp.on('payment.failed', (resp: any) => {
            reject(new Error(resp?.error?.description || 'Razorpay payment failed'));
          });
          rzp.open();
        });
      }

      if (firstChild) {
        setActiveOrder(firstChild);
        setTrackingOpen(true);
      }

      updateCart(() => ({}));
      setCartOpen(false);
      notify(
        paymentMethod === 'ONLINE_RAZORPAY'
          ? 'Payment confirmed & order sent to kitchen!'
          : isQrTableSession
            ? `Order sent to kitchen for Table ${tableNo || ''}!`
            : 'Order placed successfully!',
      );
    } catch (err: any) {
      notify(err.message || 'Order failed', true);
    } finally {
      setSubmitting(false);
    }
  };

  const handleTableAlert = async (alertType: 'CALL_WAITER' | 'REQUEST_BILL') => {
    if (!restaurant || !tableId) return;
    setAlertSending(true);
    try {
      const res = await fetch(`${API_BASE}/restaurants/public/tables/${tableId}/alert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantId: restaurant.id,
          tableNumber: tableNo || undefined,
          alertType,
        }),
      });
      if (!res.ok) throw new Error('Failed to send alert');
      notify(
        alertType === 'REQUEST_BILL'
          ? `Bill requested for Table ${tableNo}! Staff notified.`
          : `Waiter called to Table ${tableNo}!`,
      );
    } catch (err: any) {
      notify(err.message || 'Could not notify staff', true);
    } finally {
      setAlertSending(false);
    }
  };

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return categories
      .filter((c) => selectedCategoryId === 'ALL' || c.id === selectedCategoryId)
      .map((cat) => ({
        ...cat,
        items: (cat.items || []).filter((item) => {
          if (dietFilter !== 'ALL') {
            const dt = (item.dietaryType || '').toUpperCase();
            if (dietFilter === 'VEG' && dt !== 'VEG' && dt !== 'VEGAN') return false;
            if (dietFilter === 'EGG' && dt !== 'EGG') return false;
            if (dietFilter === 'NON_VEG' && dt !== 'NON_VEG') return false;
          }
          if (q) {
            return (
              item.name.toLowerCase().includes(q) ||
              (item.description || '').toLowerCase().includes(q)
            );
          }
          return true;
        }),
      }))
      .filter((c) => c.items.length > 0);
  }, [categories, selectedCategoryId, dietFilter, searchQuery]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#fdfbf9] flex items-center justify-center">
        <div className="flex items-center gap-3 px-5 py-3 rounded-2xl bg-white border border-slate-200 shadow-sm text-sm font-semibold">
          <Loader2 className="w-5 h-5 animate-spin text-[#ff334b]" />
          Loading menu...
        </div>
      </div>
    );
  }

  if (error || !restaurant) {
    return (
      <div className="min-h-screen bg-[#fdfbf9] flex flex-col items-center justify-center p-6 text-center">
        <AlertTriangle className="w-10 h-10 text-[#ff334b] mb-3" />
        <h1 className="text-xl font-bold text-slate-900">Menu Unavailable</h1>
        <p className="text-sm text-slate-500 mt-1">{error || 'Restaurant not found'}</p>
        <Link
          href="/"
          className="mt-4 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
        >
          Back to Explore
        </Link>
      </div>
    );
  }

  const elapsedSec = activeOrder
    ? Math.max(0, Math.floor((nowMs - new Date(activeOrder.createdAt).getTime()) / 1000))
    : 0;
  const prepMM = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const prepSS = String(elapsedSec % 60).padStart(2, '0');

  return (
    <div className="min-h-screen bg-[#fdfbf9] pb-28">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
                  {restaurant.name}
                </h1>
                {restaurant.isAcceptingOrders === false && (
                  <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-bold">
                    CLOSED
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 truncate flex items-center gap-1">
                <MapPin className="w-3 h-3 shrink-0" />
                {restaurant.addressLine1}, {restaurant.city || 'Bengaluru'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeOrder && (
              <button
                type="button"
                onClick={() => setTrackingOpen(true)}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer animate-pulse"
              >
                <Clock className="w-3.5 h-3.5" />
                Track #{activeOrder.orderNumber}
              </button>
            )}
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-[#ff334b] hover:bg-[#e0283f] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              Cart ({totalCount})
            </button>
          </div>
        </div>

        {/* Table QR Banner */}
        {isQrTableSession && (
          <div className="bg-slate-900 text-white">
            <div className="max-w-5xl mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold">
                <QrCode className="w-4 h-4 text-[#ff334b]" />
                <span>
                  Dining at <span className="text-[#ff334b]">Table {tableNo || 'Assigned'}</span> · Independent Table Session
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={alertSending}
                  onClick={() => handleTableAlert('CALL_WAITER')}
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <BellRing className="w-3.5 h-3.5 text-amber-300" />
                  Call Waiter
                </button>
                <button
                  type="button"
                  disabled={alertSending}
                  onClick={() => handleTableAlert('REQUEST_BILL')}
                  className="px-2.5 py-1 rounded-lg bg-[#ff334b] hover:bg-[#e0283f] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Receipt className="w-3.5 h-3.5" />
                  Request Bill
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-5 space-y-5">
        {toast && (
          <div
            className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 animate-fade-in-up ${
              toast.isError
                ? 'bg-red-50 border-red-200 text-red-700'
                : 'bg-emerald-50 border-emerald-200 text-emerald-700'
            }`}
          >
            {toast.isError ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{toast.msg}</span>
          </div>
        )}

        {/* Labels & Active Modes */}
        <div className="flex flex-wrap items-center gap-2 animate-fade-in-up">
          {(restaurant.labels || []).map((lbl) => (
            <span
              key={lbl}
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                LABEL_COLORS[lbl.toLowerCase()] || 'bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              {lbl}
            </span>
          ))}
          {restaurant.isDeliveryEnabled && (
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white border border-slate-200 text-slate-600 inline-flex items-center gap-1">
              <Truck className="w-3 h-3" /> Delivery
            </span>
          )}
          {restaurant.isDineInEnabled && (
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white border border-slate-200 text-slate-600 inline-flex items-center gap-1">
              <Utensils className="w-3 h-3" /> Dine-In
            </span>
          )}
          {restaurant.isTakeawayEnabled && (
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white border border-slate-200 text-slate-600 inline-flex items-center gap-1">
              <ShoppingBag className="w-3 h-3" /> Takeaway
            </span>
          )}
        </div>

        {/* Search & Dietary Filters */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-sm">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search dishes at ${restaurant.name}...`}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm focus:outline-none focus:border-[#ff334b]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(['ALL', 'VEG', 'EGG', 'NON_VEG'] as const).map((df) => (
              <button
                key={df}
                type="button"
                onClick={() => setDietFilter(df)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
                  dietFilter === df
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {df === 'VEG' && <DietaryIcon type="VEG" />}
                {df === 'EGG' && <DietaryIcon type="EGG" />}
                {df === 'NON_VEG' && <DietaryIcon type="NON_VEG" />}
                <span>
                  {df === 'ALL'
                    ? 'All Dishes'
                    : df === 'VEG'
                      ? 'Veg'
                      : df === 'EGG'
                        ? 'Egg'
                        : 'Non-Veg'}
                </span>
              </button>
            ))}
          </div>

          {/* Category Pills */}
          <div className="flex items-center gap-2 overflow-x-auto scrollbar-none pt-1">
            <button
              type="button"
              onClick={() => setSelectedCategoryId('ALL')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold shrink-0 cursor-pointer transition-colors ${
                selectedCategoryId === 'ALL'
                  ? 'bg-[#ff334b] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              All Categories
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategoryId(cat.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold shrink-0 cursor-pointer transition-colors ${
                  selectedCategoryId === cat.id
                    ? 'bg-[#ff334b] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {cat.name} ({cat.items?.length || 0})
              </button>
            ))}
          </div>
        </div>

        {/* Menu List */}
        {filteredCategories.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            No matching dishes found.
          </div>
        ) : (
          <div className="space-y-6">
            {filteredCategories.map((cat) => (
              <section key={cat.id} className="space-y-3 animate-fade-in-up">
                <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <span>{cat.name}</span>
                  <span className="text-xs font-semibold text-slate-400">
                    ({cat.items.length})
                  </span>
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {cat.items.map((item) => {
                    const qty = cart[item.id]?.quantity || 0;
                    return (
                      <div
                        key={item.id}
                        className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between gap-4 hover:shadow-md transition-shadow"
                      >
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex items-center gap-2">
                            <DietaryIcon type={item.dietaryType} />
                            <h3 className="text-sm font-bold text-slate-900 truncate">
                              {item.name}
                            </h3>
                          </div>
                          <p className="text-sm font-extrabold text-slate-900">
                            ₹{(item.basePricePaise / 100).toFixed(0)}
                          </p>
                          {item.description && (
                            <p className="text-xs text-slate-500 line-clamp-2">
                              {item.description}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-col items-center gap-2 shrink-0">
                          <img
                            src={resolveDishImage(item)}
                            alt={item.name}
                            onError={(e) => {
                              const target = e.currentTarget;
                              if (target.src !== DEFAULT_DISH_IMAGE) {
                                target.src = DEFAULT_DISH_IMAGE;
                              }
                            }}
                            className="w-24 h-24 rounded-xl object-cover border border-slate-200 bg-slate-100 shadow-xs"
                          />
                          {qty === 0 ? (
                            <button
                              type="button"
                              disabled={!item.isAvailable || restaurant.isAcceptingOrders === false}
                              onClick={() => addItem(item)}
                              className="px-4 py-1.5 rounded-xl border border-[#ff334b] bg-rose-50 hover:bg-[#ff334b] text-[#ff334b] hover:text-white text-xs font-extrabold transition-colors cursor-pointer disabled:opacity-40"
                            >
                              ADD +
                            </button>
                          ) : (
                            <div className="inline-flex items-center gap-2 bg-[#ff334b] text-white rounded-xl px-2 py-1 shadow-sm">
                              <button
                                type="button"
                                onClick={() => decrementItem(item.id)}
                                className="p-0.5 hover:bg-white/20 rounded cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="text-xs font-extrabold min-w-[16px] text-center">
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => addItem(item)}
                                className="p-0.5 hover:bg-white/20 rounded cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </main>

      {/* Floating Bottom Cart Bar */}
      {totalCount > 0 && (
        <div className="fixed bottom-4 inset-x-0 z-30 px-4 pointer-events-none">
          <div className="max-w-xl mx-auto pointer-events-auto">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="w-full py-3.5 px-5 rounded-2xl bg-[#ff334b] hover:bg-[#e0283f] text-white shadow-xl flex items-center justify-between cursor-pointer animate-fade-in-up"
            >
              <div className="text-left">
                <p className="text-xs font-bold opacity-90">
                  {totalCount} {totalCount === 1 ? 'ITEM' : 'ITEMS'}
                  {isQrTableSession ? ` · TABLE ${tableNo}` : ''}
                </p>
                <p className="text-base font-extrabold">
                  ₹{(payablePaise / 100).toFixed(0)}
                </p>
              </div>
              <span className="text-sm font-extrabold flex items-center gap-1">
                View Cart &amp; Order <ChevronRight className="w-4 h-4" />
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Slide-Over Cart & Checkout Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex justify-end">
          <div className="w-full max-w-md bg-white h-full overflow-y-auto p-5 flex flex-col justify-between gap-5 animate-slide-in-right">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">
                    Your Order {isQrTableSession ? `· Table ${tableNo}` : ''}
                  </h2>
                  <p className="text-xs text-slate-500">{restaurant.name}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setCartOpen(false)}
                  className="p-2 rounded-xl hover:bg-slate-100 text-slate-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {cartEntries.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500">
                  Your cart is empty. Add dishes from the menu!
                </div>
              ) : (
                <>
                  {/* Cart Items */}
                  <div className="space-y-2.5">
                    {cartEntries.map(({ item, quantity }) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <DietaryIcon type={item.dietaryType} />
                            <p className="text-xs font-bold text-slate-900 truncate">
                              {item.name}
                            </p>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            ₹{((item.basePricePaise * quantity) / 100).toFixed(0)}
                          </p>
                        </div>
                        <div className="inline-flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2 py-1">
                          <button
                            type="button"
                            onClick={() => decrementItem(item.id)}
                            className="text-slate-600 cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="text-xs font-bold">{quantity}</span>
                          <button
                            type="button"
                            onClick={() => addItem(item)}
                            className="text-[#ff334b] cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Coupon Code */}
                  <div className="p-3 rounded-xl border border-slate-200 space-y-2">
                    <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-[#ff334b]" /> Apply Coupon
                    </label>
                    <div className="flex gap-2">
                      <input
                        value={couponCode}
                        onChange={(e) => setCouponCode(e.target.value)}
                        placeholder="e.g. WELCOME50"
                        className="flex-1 px-3 py-2 rounded-lg border border-slate-200 text-xs uppercase"
                      />
                      <button
                        type="button"
                        onClick={handleApplyCoupon}
                        className="px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
                      >
                        Apply
                      </button>
                    </div>
                    {couponMessage && (
                      <p className="text-[11px] font-semibold text-emerald-700">
                        {couponMessage}
                      </p>
                    )}
                  </div>

                  {/* Fulfilment Mode */}
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-slate-700">Order Mode</p>
                    {isQrTableSession ? (
                      <div className="p-3 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center justify-between">
                        <span>Dine-In · Table {tableNo}</span>
                        <span className="text-[#ff334b]">QR Verified</span>
                      </div>
                    ) : (
                      <div className="grid grid-cols-3 gap-2">
                        {restaurant.isDeliveryEnabled && (
                          <button
                            type="button"
                            onClick={() => setFulfilmentType('DELIVERY')}
                            className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                              fulfilmentType === 'DELIVERY'
                                ? 'bg-[#ff334b] text-white border-[#ff334b]'
                                : 'bg-white text-slate-700 border-slate-200'
                            }`}
                          >
                            Delivery
                          </button>
                        )}
                        {restaurant.isTakeawayEnabled && (
                          <button
                            type="button"
                            onClick={() => setFulfilmentType('TAKEAWAY')}
                            className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                              fulfilmentType === 'TAKEAWAY'
                                ? 'bg-[#ff334b] text-white border-[#ff334b]'
                                : 'bg-white text-slate-700 border-slate-200'
                            }`}
                          >
                            Takeaway
                          </button>
                        )}
                        {restaurant.isDineInEnabled && (
                          <button
                            type="button"
                            onClick={() => setFulfilmentType('DINE_IN')}
                            className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                              fulfilmentType === 'DINE_IN'
                                ? 'bg-[#ff334b] text-white border-[#ff334b]'
                                : 'bg-white text-slate-700 border-slate-200'
                            }`}
                          >
                            Dine-In
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Guest Info & Address */}
                  <form id="web-checkout-form" onSubmit={handlePlaceOrder} className="space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Your Name *
                        </label>
                        <input
                          required
                          value={guestName}
                          onChange={(e) => setGuestName(e.target.value)}
                          placeholder="Rahul Sharma"
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Phone Number *
                        </label>
                        <input
                          required
                          value={guestPhone}
                          onChange={(e) => setGuestPhone(e.target.value)}
                          placeholder="9876543210"
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                        />
                      </div>
                    </div>

                    {fulfilmentType === 'DELIVERY' && (
                      <div className="space-y-2">
                        <input
                          required
                          value={deliveryLine1}
                          onChange={(e) => setDeliveryLine1(e.target.value)}
                          placeholder="Flat / House No., Street Address *"
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                        />
                        <input
                          value={deliveryPin}
                          onChange={(e) => setDeliveryPin(e.target.value)}
                          placeholder="PIN Code (e.g. 560001)"
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                        />
                      </div>
                    )}
                    {/* Payment Method */}
                    <div className="space-y-2 pt-1">
                      <p className="text-xs font-bold text-slate-700">Payment Method</p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setPaymentMethod('ONLINE_RAZORPAY')}
                          className={`py-2.5 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 cursor-pointer ${
                            paymentMethod === 'ONLINE_RAZORPAY'
                              ? 'bg-[#ff334b] text-white border-[#ff334b]'
                              : 'bg-white text-slate-700 border-slate-200'
                          }`}
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          Razorpay Online
                        </button>
                        <button
                          type="button"
                          onClick={() => setPaymentMethod('CASH')}
                          className={`py-2.5 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 cursor-pointer ${
                            paymentMethod === 'CASH'
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-200'
                          }`}
                        >
                          <Banknote className="w-3.5 h-3.5" />
                          {fulfilmentType === 'DELIVERY' ? 'Cash on Delivery' : 'Pay Cash'}
                        </button>
                      </div>
                    </div>
                  </form>
                </>
              )}
            </div>

            {cartEntries.length > 0 && (
              <div className="border-t border-slate-100 pt-4 space-y-3">
                <div className="flex justify-between text-xs text-slate-600">
                  <span>Subtotal</span>
                  <span>₹{(subtotalPaise / 100).toFixed(0)}</span>
                </div>
                {couponDiscountPaise > 0 && (
                  <div className="flex justify-between text-xs text-emerald-700 font-semibold">
                    <span>Coupon Discount</span>
                    <span>-₹{(couponDiscountPaise / 100).toFixed(0)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-extrabold text-slate-900">
                  <span>Total Payable</span>
                  <span>₹{(payablePaise / 100).toFixed(0)}</span>
                </div>
                <button
                  type="submit"
                  form="web-checkout-form"
                  disabled={submitting}
                  className="w-full py-3 rounded-xl bg-[#ff334b] hover:bg-[#e0283f] text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Placing Order...
                    </>
                  ) : (
                    <>
                      Place Order · ₹{(payablePaise / 100).toFixed(0)}
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Live Order Tracking Modal */}
      {trackingOpen && activeOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-fade-in-up">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-[#ff334b] uppercase tracking-wider">
                  Live Order Tracking
                </p>
                <h3 className="text-lg font-extrabold text-slate-900">
                  Order #{activeOrder.orderNumber}
                </h3>
                <p className="text-xs text-slate-500">
                  Status: <span className="font-bold text-slate-800">{activeOrder.status}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDisclaimerOpen(true)}
                className="text-right cursor-pointer"
              >
                <span className="text-xs font-bold text-[#ff334b] inline-flex items-center">
                  Time Guarantee <ChevronRight className="w-3.5 h-3.5" />
                </span>
                <span className="block text-[11px] italic text-slate-400">
                  Not Applicable
                </span>
              </button>
            </div>

            {activeOrder.pickupCode && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Ticket className="w-5 h-5 text-emerald-700" />
                  <div>
                    <p className="text-[10px] font-bold text-emerald-700 uppercase">
                      Pickup Token Number
                    </p>
                    <p className="text-xl font-black text-emerald-800">
                      {activeOrder.pickupCode}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-emerald-700">
                  Show at counter
                </span>
              </div>
            )}

            {(activeOrder.status === 'ACCEPTED' || activeOrder.status === 'PREPARING') && (
              <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-between">
                <div className="flex items-center gap-2 text-indigo-900 text-xs font-bold">
                  <ChefHat className="w-4 h-4" />
                  Kitchen preparing your order
                </div>
                <span className="font-mono font-black text-sm text-indigo-900">
                  {prepMM}:{prepSS}
                </span>
              </div>
            )}

            {/* Order More (Running Table Tab) + Table Actions */}
            <div className="space-y-2 pt-2">
              <button
                type="button"
                onClick={() => setTrackingOpen(false)}
                className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#ff334b]" />
                {isQrTableSession
                  ? `Order More (Add more items to Table ${tableNo})`
                  : 'Order More Items'}
              </button>

              {isQrTableSession && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={alertSending}
                    onClick={() => handleTableAlert('CALL_WAITER')}
                    className="py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <BellRing className="w-3.5 h-3.5 text-amber-600" />
                    Call Waiter
                  </button>
                  <button
                    type="button"
                    disabled={alertSending}
                    onClick={() => handleTableAlert('REQUEST_BILL')}
                    className="py-2 rounded-xl border border-[#ff334b]/30 bg-rose-50 hover:bg-rose-100 text-[#ff334b] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    Request Bill
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Time Guarantee Disclaimer Modal */}
      {disclaimerOpen && (
        <div className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-3 shadow-2xl">
            <h3 className="text-base font-extrabold text-slate-900">
              Time Guarantee Disclaimer
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Preparation and delivery durations are best-effort estimates based on live kitchen load and route conditions. Time Guarantee is <strong>Not Applicable</strong> for Dine-In, Takeaway, peak-hour surges, weather/traffic disruptions, or multi-item customised orders. Delays do not automatically qualify for refunds or fee waivers.
            </p>
            <button
              type="button"
              onClick={() => setDisclaimerOpen(false)}
              className="w-full py-2.5 rounded-xl bg-[#ff334b] text-white text-xs font-bold cursor-pointer"
            >
              Understood
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function RestaurantMenuOrderPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#fdfbf9] flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-[#ff334b]" />
        </div>
      }
    >
      <RestaurantMenuOrderContent />
    </Suspense>
  );
}
