'use client';

import React, { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Search,
  ShoppingBag,
  Plus,
  Minus,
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
  BookOpen,
  LayoutGrid,
  List,
  Timer,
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

export const API_BASE = process.env.NEXT_PUBLIC_API_URL || '/api/v1';

export interface MenuItemData {
  id: string;
  name: string;
  description?: string | null;
  basePricePaise: number;
  dietaryType: string;
  preparationTimeMinutes?: number;
  imageUrl?: string | null;
  images?: Array<string | { url?: string | null; imageUrl?: string | null }>;
  isAvailable: boolean;
}

export interface MenuCategoryData {
  id: string;
  name: string;
  description?: string | null;
  items: MenuItemData[];
}

export interface RestaurantData {
  id: string;
  name: string;
  slug: string;
  address?: string;
  addressLine1?: string;
  city?: string;
  isAcceptingOrders?: boolean;
  isDeliveryEnabled?: boolean;
  isDineInEnabled?: boolean;
  isTakeawayEnabled?: boolean;
  deliveryFeePaise?: number;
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
  subtotalPaise?: number;
  deliveryFeePaise?: number;
  platformFeePaise?: number;
  taxPaise?: number;
  discountPaise?: number;
  totalAmountPaise: number;
  pickupCode?: string | null;
  estimatedReadyAt?: string | null;
  createdAt: string;
}

export interface QrEditorialOrderingProps {
  restaurantSlugOrId: string;
  tableId?: string;
  tableNo?: string;
  qrToken?: string;
  seatingCapacity?: number;
}

const FALLBACK_DISH_IMAGES: Array<[RegExp, string]> = [
  [/biryani|pulao|kushka/i, 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=900&q=85'],
  [/pizza|margherita|pepperoni/i, 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=900&q=85'],
  [/burger|wings|fries/i, 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=900&q=85'],
  [/dosa|idli|vada|uttapam/i, 'https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&w=900&q=85'],
  [/coffee|latte|chai|tea|espresso/i, 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=900&q=85'],
  [/fried rice|noodles|manchurian|schezwan|chilli/i, 'https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=900&q=85'],
  [/roll|kathi|shawarma|wrap/i, 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?auto=format&fit=crop&w=900&q=85'],
  [/paneer|masala|curry|butter|dal|tikka/i, 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=900&q=85'],
  [/dessert|cake|brownie|gulab|ice cream|kulfi/i, 'https://images.unsplash.com/photo-1551024601-bec78aea704b?auto=format&fit=crop&w=900&q=85'],
];

const DEFAULT_DISH_IMAGE =
  'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=900&q=85';

const HERO_FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1600&q=85';

function resolveDishImage(item: MenuItemData): string {
  const firstImg = item.images?.[0];
  const fromArray =
    typeof firstImg === 'string'
      ? firstImg
      : firstImg?.url || firstImg?.imageUrl;
  const direct = item.imageUrl || fromArray;
  if (direct && direct.trim().length > 0) return direct;
  for (const [pattern, url] of FALLBACK_DISH_IMAGES) {
    if (pattern.test(item.name)) return url;
  }
  return DEFAULT_DISH_IMAGE;
}

function DietaryIcon({ type }: { type: string }) {
  const upper = (type || '').toUpperCase();
  if (upper === 'VEG' || upper === 'VEGAN') {
    return (
      <span
        title="Vegetarian"
        className="inline-flex items-center justify-center w-4 h-4 rounded-[4px] border border-emerald-700 bg-white/95 shrink-0"
      >
        <span className="w-2 h-2 rounded-full bg-emerald-700" />
      </span>
    );
  }
  if (upper === 'EGG') {
    return (
      <span
        title="Contains Egg"
        className="inline-flex items-center justify-center w-4 h-4 rounded-[4px] border border-amber-600 bg-white/95 shrink-0"
      >
        <span className="w-2 h-2 rounded-full bg-amber-600" />
      </span>
    );
  }
  return (
    <span
      title="Non-Vegetarian"
      className="inline-flex items-center justify-center w-4 h-4 rounded-[4px] border border-red-600 bg-white/95 shrink-0"
    >
      <span className="w-0 h-0 border-l-[4px] border-r-[4px] border-b-[7px] border-l-transparent border-r-transparent border-b-red-600" />
    </span>
  );
}

const ORDER_STEPS = [
  { key: 'PLACED', label: 'Placed' },
  { key: 'ACCEPTED', label: 'Accepted' },
  { key: 'PREPARING', label: 'Preparing' },
  { key: 'READY', label: 'Ready' },
] as const;

function resolveStepIndex(status: string): number {
  const s = (status || '').toUpperCase();
  if (s === 'COMPLETED' || s === 'DELIVERED' || s === 'SERVED' || s === 'READY_FOR_PICKUP' || s === 'READY') return 3;
  if (s === 'PREPARING' || s === 'IN_PREPARATION') return 2;
  if (s === 'ACCEPTED' || s === 'CONFIRMED') return 1;
  return 0;
}

export function QrEditorialOrdering({
  restaurantSlugOrId,
  tableId = '',
  tableNo = '',
  qrToken = '',
  seatingCapacity,
}: QrEditorialOrderingProps) {
  const isQrTableSession = Boolean(tableId && qrToken);

  const [restaurant, setRestaurant] = useState<RestaurantData | null>(null);
  const [categories, setCategories] = useState<MenuCategoryData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [dietFilter, setDietFilter] = useState<'ALL' | 'VEG' | 'EGG' | 'NON_VEG'>('ALL');
  const [viewMode, setViewMode] = useState<'gallery' | 'compact'>('gallery');

  const [cart, setCart] = useState<Record<string, CartEntry>>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [menuIndexOpen, setMenuIndexOpen] = useState(false);
  const [inspectedItem, setInspectedItem] = useState<{ item: MenuItemData; categoryName: string } | null>(null);
  const [modalQty, setModalQty] = useState(1);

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
  const [feeConfig, setFeeConfig] = useState<{
    platformFeePaise: number;
    gstRateBps: number;
    defaultDeliveryFeePaise: number;
    overrideDeliveryFee: boolean;
  }>({ platformFeePaise: 0, gstRateBps: 0, defaultDeliveryFeePaise: 0, overrideDeliveryFee: false });
  const [paymentMethod, setPaymentMethod] = useState<'ONLINE_RAZORPAY' | 'CASH'>('ONLINE_RAZORPAY');
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<{ msg: string; isError?: boolean } | null>(null);

  // Active order tracking state
  const [activeOrder, setActiveOrder] = useState<TrackedOrder | null>(null);
  const [trackingOpen, setTrackingOpen] = useState(false);
  const [disclaimerOpen, setDisclaimerOpen] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [alertSending, setAlertSending] = useState(false);

  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

  const notify = useCallback((msg: string, isError = false) => {
    setToast({ msg, isError });
    setTimeout(() => setToast(null), 4000);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setGuestName(localStorage.getItem('yoters_web_guest_name') || '');
    setGuestPhone(localStorage.getItem('yoters_web_guest_phone') || '');
  }, []);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    fetch(`${API_BASE}/public/homepage`)
      .then((r) => r.json())
      .then((json) => {
        const fc = (json?.data || json)?.feeConfig;
        if (fc) {
          setFeeConfig({
            platformFeePaise: Number(fc.platformFeePaise || 0),
            gstRateBps: Number(fc.gstRateBps || 0),
            defaultDeliveryFeePaise: Number(fc.defaultDeliveryFeePaise || 0),
            overrideDeliveryFee: Boolean(fc.overrideDeliveryFee),
          });
        }
      })
      .catch(() => {});
  }, []);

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
          if (payload.restaurant.isDineInEnabled) setFulfilmentType('DINE_IN');
          else if (payload.restaurant.isTakeawayEnabled) setFulfilmentType('TAKEAWAY');
          else if (payload.restaurant.isDeliveryEnabled) setFulfilmentType('DELIVERY');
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

  const addItem = (item: MenuItemData, delta = 1) => {
    updateCart((prev) => {
      const existing = prev[item.id];
      return {
        ...prev,
        [item.id]: { item, quantity: (existing?.quantity || 0) + delta },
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

  const openDishSheet = (item: MenuItemData, categoryName: string) => {
    setInspectedItem({ item, categoryName });
    setModalQty(1);
  };

  const cartEntries = Object.values(cart);
  const totalCount = cartEntries.reduce((s, e) => s + e.quantity, 0);
  const subtotalPaise = cartEntries.reduce(
    (s, e) => s + e.item.basePricePaise * e.quantity,
    0,
  );
  const deliveryFeePaise =
    fulfilmentType === 'DELIVERY'
      ? feeConfig.overrideDeliveryFee
        ? feeConfig.defaultDeliveryFeePaise
        : Number(restaurant?.deliveryFeePaise || 0) > 0
          ? Number(restaurant?.deliveryFeePaise || 0)
          : feeConfig.defaultDeliveryFeePaise
      : 0;
  const platformFeePaise = cartEntries.length > 0 ? feeConfig.platformFeePaise : 0;
  const taxPaise =
    feeConfig.gstRateBps > 0
      ? Math.round((subtotalPaise * feeConfig.gstRateBps) / 10000)
      : 0;
  const payablePaise = Math.max(
    0,
    subtotalPaise + deliveryFeePaise + platformFeePaise + taxPaise - couponDiscountPaise,
  );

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
            theme: { color: '#141413' },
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

  const signatureDishes = useMemo(() => {
    const picked: Array<{ item: MenuItemData; categoryName: string }> = [];
    for (const cat of categories) {
      for (const item of cat.items || []) {
        if (!item.isAvailable) continue;
        picked.push({ item, categoryName: cat.name });
        if (picked.length >= 6) return picked;
      }
    }
    return picked;
  }, [categories]);

  const heroImageUrl = useMemo(() => {
    if (signatureDishes.length > 0) {
      return resolveDishImage(signatureDishes[0].item);
    }
    return HERO_FALLBACK_IMAGE;
  }, [signatureDishes]);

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
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="w-11 h-11 rounded-full border border-[#E5DFD5] bg-white flex items-center justify-center shadow-sm">
            <Loader2 className="w-5 h-5 animate-spin text-[#141413]" />
          </div>
          <p className="font-editorial text-xl text-[#141413]">Curating the menu...</p>
          <p className="text-xs text-[#787166]">Fetching live dishes &amp; pricing</p>
        </div>
      </div>
    );
  }

  if (error || !restaurant) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-sm bg-white border border-[#E9E4DC] rounded-3xl p-8 shadow-sm space-y-4">
          <AlertTriangle className="w-10 h-10 text-[#FF334B] mx-auto" />
          <h1 className="font-editorial text-2xl text-[#141413]">Menu Unavailable</h1>
          <p className="text-xs text-[#6F6A62] leading-relaxed">
            {error || 'This restaurant or table session could not be found.'}
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#141413] text-white text-xs font-semibold"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Explore Restaurants
          </Link>
        </div>
      </div>
    );
  }

  const displayAddress = [restaurant.address || restaurant.addressLine1, restaurant.city]
    .filter(Boolean)
    .join(', ');
  const elapsedSec = activeOrder
    ? Math.max(0, Math.floor((nowMs - new Date(activeOrder.createdAt).getTime()) / 1000))
    : 0;
  const prepMM = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const prepSS = String(elapsedSec % 60).padStart(2, '0');
  const activeStepIdx = activeOrder ? resolveStepIndex(activeOrder.status) : 0;

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#141413] pb-32">
      {/* Immersive Image-First Editorial Cover */}
      <section className="relative h-[300px] sm:h-[360px] w-full overflow-hidden bg-[#141413]">
        <img
          src={heroImageUrl}
          alt={restaurant.name}
          onError={(e) => {
            if (e.currentTarget.src !== HERO_FALLBACK_IMAGE) {
              e.currentTarget.src = HERO_FALLBACK_IMAGE;
            }
          }}
          className="absolute inset-0 w-full h-full object-cover scale-[1.02] opacity-85"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#141413] via-[#141413]/55 to-[#141413]/35" />

        {/* Overlay Minimal Navigation */}
        <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 pt-4 sm:pt-5 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-black/35 hover:bg-black/55 backdrop-blur-md border border-white/15 text-white text-xs font-medium transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Explore</span>
          </Link>

          <div className="flex items-center gap-2">
            {activeOrder && (
              <button
                type="button"
                onClick={() => setTrackingOpen(true)}
                className="px-3.5 py-2 rounded-full bg-emerald-500/95 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-lg cursor-pointer"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                Order #{activeOrder.orderNumber}
              </button>
            )}
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="px-4 py-2 rounded-full bg-white/95 hover:bg-white text-[#141413] text-xs font-bold flex items-center gap-1.5 shadow-lg cursor-pointer transition-colors"
            >
              <ShoppingBag className="w-3.5 h-3.5 text-[#FF334B]" />
              <span>Bag ({totalCount})</span>
            </button>
          </div>
        </div>

        {/* Editorial Headline & Restaurant Metadata */}
        <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 h-[calc(100%-64px)] flex flex-col justify-end pb-7">
          <div className="flex flex-wrap items-center gap-2 mb-2.5">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold tracking-wide backdrop-blur-md border ${
                restaurant.isAcceptingOrders === false
                  ? 'bg-red-500/25 border-red-300/40 text-red-100'
                  : 'bg-emerald-500/20 border-emerald-300/35 text-emerald-100'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  restaurant.isAcceptingOrders === false ? 'bg-red-400' : 'bg-emerald-400'
                }`}
              />
              {restaurant.isAcceptingOrders === false ? 'Kitchen Closed' : 'Kitchen Open'}
            </span>
            {(restaurant.labels || []).slice(0, 3).map((lbl) => (
              <span
                key={lbl}
                className="px-2.5 py-1 rounded-full text-[11px] font-medium tracking-wide bg-white/15 backdrop-blur-md border border-white/15 text-white/95 uppercase"
              >
                {lbl}
              </span>
            ))}
          </div>

          <h1 className="font-editorial text-3xl sm:text-5xl font-semibold text-white tracking-tight leading-[1.08]">
            {restaurant.name}
          </h1>

          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/80">
            {displayAddress && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-white/70" />
                {displayAddress}
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <Utensils className="w-3.5 h-3.5 text-white/70" />
              {categories.length} curated sections
            </span>
          </div>
        </div>
      </section>

      {/* Table Session Concierge Strip */}
      {isQrTableSession ? (
        <div className="bg-[#141413] text-white border-t border-white/10">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center">
                <QrCode className="w-4 h-4 text-[#FF334B]" />
              </div>
              <div>
                <p className="text-xs font-bold tracking-wide uppercase">
                  Table {tableNo || 'Assigned'}
                  {seatingCapacity ? ` · ${seatingCapacity} Seats` : ''}
                </p>
                <p className="text-[11px] text-white/65">
                  QR Verified Table Ordering · Add courses anytime
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={alertSending}
                onClick={() => handleTableAlert('CALL_WAITER')}
                className="px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <BellRing className="w-3.5 h-3.5 text-amber-300" />
                Call Server
              </button>
              <button
                type="button"
                disabled={alertSending}
                onClick={() => handleTableAlert('REQUEST_BILL')}
                className="px-3.5 py-1.5 rounded-full bg-[#FF334B] hover:bg-[#E2263C] text-white text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Receipt className="w-3.5 h-3.5" />
                Request Bill
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white border-b border-[#EAE5DC]">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] uppercase tracking-[0.12em] font-semibold text-[#787166]">
              Available Fulfilment
            </p>
            <div className="flex items-center gap-2">
              {restaurant.isDineInEnabled && (
                <button
                  type="button"
                  onClick={() => setFulfilmentType('DINE_IN')}
                  className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                    fulfilmentType === 'DINE_IN'
                      ? 'bg-[#141413] text-white border-[#141413]'
                      : 'bg-[#FAF8F5] text-[#4E4A44] border-[#E4DEC9]'
                  }`}
                >
                  <Utensils className="w-3 h-3" /> Dine-In
                </button>
              )}
              {restaurant.isTakeawayEnabled && (
                <button
                  type="button"
                  onClick={() => setFulfilmentType('TAKEAWAY')}
                  className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                    fulfilmentType === 'TAKEAWAY'
                      ? 'bg-[#141413] text-white border-[#141413]'
                      : 'bg-[#FAF8F5] text-[#4E4A44] border-[#E4DEC9]'
                  }`}
                >
                  <ShoppingBag className="w-3 h-3" /> Takeaway
                </button>
              )}
              {restaurant.isDeliveryEnabled && (
                <button
                  type="button"
                  onClick={() => setFulfilmentType('DELIVERY')}
                  className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                    fulfilmentType === 'DELIVERY'
                      ? 'bg-[#141413] text-white border-[#141413]'
                      : 'bg-[#FAF8F5] text-[#4E4A44] border-[#E4DEC9]'
                  }`}
                >
                  <Truck className="w-3 h-3" /> Delivery
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-4">
          <div
            className={`px-4 py-3 rounded-2xl border text-xs font-semibold flex items-center gap-2.5 animate-fade-in-up ${
              toast.isError
                ? 'bg-red-50 border-red-200 text-red-700'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            {toast.isError ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{toast.msg}</span>
          </div>
        </div>
      )}

      {/* Curated Image-First Signature Strip */}
      {signatureDishes.length > 0 && !searchQuery && selectedCategoryId === 'ALL' && (
        <section className="max-w-5xl mx-auto px-4 sm:px-6 pt-7">
          <div className="flex items-end justify-between mb-3.5">
            <div>
              <p className="text-[11px] uppercase tracking-[0.16em] font-semibold text-[#8A8277]">
                From the Kitchen
              </p>
              <h2 className="font-editorial text-2xl sm:text-[26px] text-[#141413] leading-tight">
                Signature Highlights
              </h2>
            </div>
            <span className="text-[11px] text-[#8A8277] hidden sm:inline">
              Tap any dish to view details
            </span>
          </div>

          <div className="flex gap-4 overflow-x-auto scrollbar-none pb-2 -mx-4 px-4 sm:mx-0 sm:px-0">
            {signatureDishes.map(({ item, categoryName }) => {
              const qty = cart[item.id]?.quantity || 0;
              return (
                <article
                  key={`sig-${item.id}`}
                  className="w-[240px] sm:w-[260px] shrink-0 group bg-white rounded-3xl border border-[#EAE5DC] overflow-hidden shadow-[0_2px_12px_rgba(20,20,19,0.04)] hover:shadow-[0_12px_28px_rgba(20,20,19,0.08)] transition-all"
                >
                  <button
                    type="button"
                    onClick={() => openDishSheet(item, categoryName)}
                    className="block w-full text-left cursor-pointer"
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#EFECE6]">
                      <img
                        src={resolveDishImage(item)}
                        alt={item.name}
                        onError={(e) => {
                          if (e.currentTarget.src !== DEFAULT_DISH_IMAGE) {
                            e.currentTarget.src = DEFAULT_DISH_IMAGE;
                          }
                        }}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/55 to-transparent" />
                      <div className="absolute top-3 left-3 flex items-center gap-1.5">
                        <DietaryIcon type={item.dietaryType} />
                      </div>
                      {item.preparationTimeMinutes && (
                        <span className="absolute bottom-2.5 left-3 px-2 py-0.5 rounded-full bg-black/50 backdrop-blur-sm text-white text-[10px] font-medium inline-flex items-center gap-1">
                          <Timer className="w-3 h-3" /> {item.preparationTimeMinutes}m
                        </span>
                      )}
                    </div>
                  </button>

                  <div className="p-3.5 flex items-end justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => openDishSheet(item, categoryName)}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <p className="text-[10px] uppercase tracking-[0.12em] font-semibold text-[#8A8277] truncate">
                        {categoryName}
                      </p>
                      <h3 className="text-sm font-bold text-[#141413] truncate mt-0.5">
                        {item.name}
                      </h3>
                      <p className="text-sm font-extrabold text-[#141413] tabular-nums mt-1">
                        ₹{(item.basePricePaise / 100).toFixed(0)}
                      </p>
                    </button>

                    {qty === 0 ? (
                      <button
                        type="button"
                        disabled={!item.isAvailable || restaurant.isAcceptingOrders === false}
                        onClick={() => addItem(item)}
                        className="px-3.5 py-1.5 rounded-full border border-[#141413] bg-[#141413] hover:bg-[#FF334B] hover:border-[#FF334B] text-white text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-35 shrink-0"
                      >
                        Add +
                      </button>
                    ) : (
                      <div className="inline-flex items-center gap-1.5 bg-[#FF334B] text-white rounded-full px-2 py-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => decrementItem(item.id)}
                          className="p-0.5 hover:bg-white/20 rounded-full cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="text-xs font-extrabold min-w-[14px] text-center tabular-nums">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => addItem(item)}
                          className="p-0.5 hover:bg-white/20 rounded-full cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Sticky Editorial Search, Diet & Category Navigation */}
      <div className="sticky top-0 z-30 mt-6 bg-[#FAF8F5]/95 backdrop-blur-md border-y border-[#E9E4DC]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-[#8A8277] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Search dishes at ${restaurant.name}...`}
                className="w-full pl-10 pr-8 py-2 rounded-full bg-white border border-[#E5DFD5] text-xs text-[#141413] placeholder:text-[#8A8277] focus:outline-none focus:border-[#141413]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8A8277] hover:text-[#141413] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="inline-flex items-center p-0.5 rounded-full bg-white border border-[#E5DFD5]">
              <button
                type="button"
                onClick={() => setViewMode('gallery')}
                title="Image-First Gallery"
                className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                  viewMode === 'gallery' ? 'bg-[#141413] text-white' : 'text-[#787166]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('compact')}
                title="Compact List"
                className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                  viewMode === 'compact' ? 'bg-[#141413] text-white' : 'text-[#787166]'
                }`}
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Dietary Chips + Category Rail */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-1.5">
              {(['ALL', 'VEG', 'EGG', 'NON_VEG'] as const).map((df) => (
                <button
                  key={df}
                  type="button"
                  onClick={() => setDietFilter(df)}
                  className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                    dietFilter === df
                      ? 'bg-[#141413] text-white border-[#141413]'
                      : 'bg-white text-[#4E4A44] border-[#E5DFD5] hover:border-[#141413]/40'
                  }`}
                >
                  {df === 'VEG' && <DietaryIcon type="VEG" />}
                  {df === 'EGG' && <DietaryIcon type="EGG" />}
                  {df === 'NON_VEG' && <DietaryIcon type="NON_VEG" />}
                  <span>
                    {df === 'ALL'
                      ? 'All'
                      : df === 'VEG'
                        ? 'Veg'
                        : df === 'EGG'
                          ? 'Egg'
                          : 'Non-Veg'}
                  </span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-4 overflow-x-auto scrollbar-none max-w-full">
              <button
                type="button"
                onClick={() => setSelectedCategoryId('ALL')}
                className={`pb-1 text-xs font-semibold border-b-2 shrink-0 cursor-pointer transition-colors ${
                  selectedCategoryId === 'ALL'
                    ? 'border-[#FF334B] text-[#141413]'
                    : 'border-transparent text-[#787166] hover:text-[#141413]'
                }`}
              >
                All Sections
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className={`pb-1 text-xs font-semibold border-b-2 shrink-0 cursor-pointer transition-colors ${
                    selectedCategoryId === cat.id
                      ? 'border-[#FF334B] text-[#141413]'
                      : 'border-transparent text-[#787166] hover:text-[#141413]'
                  }`}
                >
                  {cat.name}
                  <span className="ml-1 text-[10px] opacity-60">{cat.items?.length || 0}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Main Editorial Menu Grid / List */}
      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-7 space-y-10">
        {filteredCategories.length === 0 ? (
          <div className="bg-white rounded-3xl border border-[#EAE5DC] p-12 text-center space-y-2">
            <p className="font-editorial text-xl text-[#141413]">No dishes match your filter</p>
            <p className="text-xs text-[#787166]">
              Try clearing your search or switching dietary filters.
            </p>
          </div>
        ) : (
          filteredCategories.map((cat) => (
            <section
              key={cat.id}
              ref={(el) => {
                sectionRefs.current[cat.id] = el;
              }}
              className="space-y-4 animate-fade-in-up scroll-mt-32"
            >
              <div className="flex items-baseline justify-between border-b border-[#EAE5DC] pb-2.5">
                <div>
                  <h2 className="font-editorial text-2xl sm:text-[28px] font-semibold text-[#141413]">
                    {cat.name}
                  </h2>
                  {cat.description && (
                    <p className="text-xs text-[#787166] mt-0.5">{cat.description}</p>
                  )}
                </div>
                <span className="text-xs font-semibold text-[#8A8277] tabular-nums">
                  {cat.items.length} {cat.items.length === 1 ? 'dish' : 'dishes'}
                </span>
              </div>

              {viewMode === 'gallery' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {cat.items.map((item) => {
                    const qty = cart[item.id]?.quantity || 0;
                    const soldOut = !item.isAvailable || restaurant.isAcceptingOrders === false;
                    return (
                      <article
                        key={item.id}
                        className="group bg-white rounded-3xl border border-[#EAE5DC] overflow-hidden flex flex-col justify-between shadow-[0_2px_10px_rgba(20,20,19,0.03)] hover:shadow-[0_14px_30px_rgba(20,20,19,0.08)] transition-all"
                      >
                        <button
                          type="button"
                          onClick={() => openDishSheet(item, cat.name)}
                          className="block text-left cursor-pointer"
                        >
                          <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#EFECE6]">
                            <img
                              src={resolveDishImage(item)}
                              alt={item.name}
                              onError={(e) => {
                                if (e.currentTarget.src !== DEFAULT_DISH_IMAGE) {
                                  e.currentTarget.src = DEFAULT_DISH_IMAGE;
                                }
                              }}
                              className={`w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 ${
                                soldOut ? 'grayscale opacity-60' : ''
                              }`}
                            />
                            <div className="absolute top-3 left-3 flex items-center gap-1.5">
                              <DietaryIcon type={item.dietaryType} />
                              {!item.isAvailable && (
                                <span className="px-2 py-0.5 rounded-full bg-black/70 text-white text-[10px] font-semibold">
                                  Sold Out
                                </span>
                              )}
                            </div>
                            {item.preparationTimeMinutes && (
                              <span className="absolute bottom-2.5 right-3 px-2.5 py-0.5 rounded-full bg-black/55 backdrop-blur-sm text-white text-[10px] font-medium inline-flex items-center gap-1">
                                <Timer className="w-3 h-3" /> {item.preparationTimeMinutes} min
                              </span>
                            )}
                          </div>

                          <div className="px-4 pt-3.5 pb-1">
                            <h3 className="text-[15px] font-bold text-[#141413] leading-snug">
                              {item.name}
                            </h3>
                            {item.description && (
                              <p className="text-xs text-[#6F6A62] line-clamp-2 mt-1 leading-relaxed">
                                {item.description}
                              </p>
                            )}
                          </div>
                        </button>

                        <div className="px-4 pb-4 pt-3 flex items-center justify-between gap-3">
                          <span className="text-base font-extrabold text-[#141413] tabular-nums">
                            ₹{(item.basePricePaise / 100).toFixed(0)}
                          </span>

                          {qty === 0 ? (
                            <button
                              type="button"
                              disabled={soldOut}
                              onClick={() => addItem(item)}
                              className="px-4 py-1.5 rounded-full border border-[#141413] bg-white hover:bg-[#141413] text-[#141413] hover:text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-35"
                            >
                              ADD +
                            </button>
                          ) : (
                            <div className="inline-flex items-center gap-2.5 bg-[#FF334B] text-white rounded-full px-2.5 py-1 shadow-sm">
                              <button
                                type="button"
                                onClick={() => decrementItem(item.id)}
                                className="p-0.5 hover:bg-white/20 rounded-full cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="text-xs font-extrabold min-w-[16px] text-center tabular-nums">
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => addItem(item)}
                                className="p-0.5 hover:bg-white/20 rounded-full cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {cat.items.map((item) => {
                    const qty = cart[item.id]?.quantity || 0;
                    const soldOut = !item.isAvailable || restaurant.isAcceptingOrders === false;
                    return (
                      <div
                        key={item.id}
                        className="bg-white rounded-2xl border border-[#EAE5DC] p-4 flex items-center justify-between gap-4 hover:shadow-md transition-shadow"
                      >
                        <button
                          type="button"
                          onClick={() => openDishSheet(item, cat.name)}
                          className="min-w-0 flex-1 space-y-1.5 text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            <DietaryIcon type={item.dietaryType} />
                            <h3 className="text-sm font-bold text-[#141413] truncate">
                              {item.name}
                            </h3>
                          </div>
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-extrabold text-[#141413] tabular-nums">
                              ₹{(item.basePricePaise / 100).toFixed(0)}
                            </p>
                            {item.preparationTimeMinutes && (
                              <span className="text-[11px] text-[#8A8277]">
                                · {item.preparationTimeMinutes} min
                              </span>
                            )}
                          </div>
                          {item.description && (
                            <p className="text-xs text-[#6F6A62] line-clamp-2">
                              {item.description}
                            </p>
                          )}
                        </button>

                        <div className="flex flex-col items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => openDishSheet(item, cat.name)}
                            className="cursor-pointer"
                          >
                            <img
                              src={resolveDishImage(item)}
                              alt={item.name}
                              onError={(e) => {
                                if (e.currentTarget.src !== DEFAULT_DISH_IMAGE) {
                                  e.currentTarget.src = DEFAULT_DISH_IMAGE;
                                }
                              }}
                              className={`w-24 h-24 rounded-2xl object-cover border border-[#EAE5DC] bg-[#EFECE6] ${
                                soldOut ? 'grayscale opacity-60' : ''
                              }`}
                            />
                          </button>
                          {qty === 0 ? (
                            <button
                              type="button"
                              disabled={soldOut}
                              onClick={() => addItem(item)}
                              className="px-4 py-1 rounded-full border border-[#141413] bg-white hover:bg-[#141413] text-[#141413] hover:text-white text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-35"
                            >
                              ADD +
                            </button>
                          ) : (
                            <div className="inline-flex items-center gap-2 bg-[#FF334B] text-white rounded-full px-2.5 py-1 shadow-sm">
                              <button
                                type="button"
                                onClick={() => decrementItem(item.id)}
                                className="p-0.5 hover:bg-white/20 rounded-full cursor-pointer"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="text-xs font-extrabold min-w-[14px] text-center tabular-nums">
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => addItem(item)}
                                className="p-0.5 hover:bg-white/20 rounded-full cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          ))
        )}
      </main>

      {/* Subtle Editorial Footer Attribution */}
      <footer className="max-w-5xl mx-auto px-4 sm:px-6 pt-12 pb-6 flex items-center justify-center">
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-white border border-[#EAE5DC] shadow-sm hover:shadow transition-shadow"
        >
          <img
            src="/yoters-logo.png"
            alt="Yoters — Skip the Queue"
            className="w-6 h-6 rounded-md object-contain"
          />
          <span className="text-[11px] font-semibold text-[#6F6A62]">
            Powered by <strong className="text-[#141413]">Yoters</strong> · Skip the Queue
          </span>
        </Link>
      </footer>

      {/* Floating Menu Index Button + Floating Cart Dock */}
      <div className="fixed bottom-4 inset-x-0 z-30 px-4 pointer-events-none">
        <div className="max-w-xl mx-auto flex flex-col items-end gap-2.5">
          {categories.length > 1 && (
            <button
              type="button"
              onClick={() => setMenuIndexOpen(true)}
              className="pointer-events-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#141413] hover:bg-black text-white text-xs font-bold shadow-lg border border-white/15 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#FF334B]" />
              Menu Index
            </button>
          )}

          {totalCount > 0 && (
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="pointer-events-auto w-full py-3.5 px-5 rounded-2xl bg-[#141413] hover:bg-black text-white shadow-2xl border border-white/10 flex items-center justify-between cursor-pointer animate-fade-in-up"
            >
              <div className="text-left">
                <p className="text-[11px] uppercase tracking-[0.12em] font-semibold text-white/70">
                  {totalCount} {totalCount === 1 ? 'Item' : 'Items'}
                  {isQrTableSession ? ` · Table ${tableNo}` : ''}
                </p>
                <p className="text-base font-extrabold tabular-nums">
                  ₹{(payablePaise / 100).toFixed(0)}
                </p>
              </div>
              <span className="px-4 py-2 rounded-xl bg-[#FF334B] text-white text-xs font-extrabold inline-flex items-center gap-1">
                Review &amp; Order <ChevronRight className="w-4 h-4" />
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Menu Category Index Modal */}
      {menuIndexOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-4"
          onClick={() => setMenuIndexOpen(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-sm w-full p-5 space-y-3 shadow-2xl animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#EAE5DC]">
              <h3 className="font-editorial text-xl text-[#141413]">Menu Sections</h3>
              <button
                type="button"
                onClick={() => setMenuIndexOpen(false)}
                className="p-1.5 rounded-full hover:bg-[#FAF8F5] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto space-y-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedCategoryId('ALL');
                  setMenuIndexOpen(false);
                }}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-[#FAF8F5] text-xs font-bold text-[#141413] cursor-pointer"
              >
                <span>All Sections</span>
                <span className="text-[#8A8277]">
                  {categories.reduce((sum, c) => sum + (c.items?.length || 0), 0)}
                </span>
              </button>
              {categories.map((cat) => (
                <button
                  key={`idx-${cat.id}`}
                  type="button"
                  onClick={() => {
                    setSelectedCategoryId('ALL');
                    setMenuIndexOpen(false);
                    setTimeout(() => {
                      sectionRefs.current[cat.id]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }, 50);
                  }}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-[#FAF8F5] text-xs font-semibold text-[#141413] cursor-pointer"
                >
                  <span>{cat.name}</span>
                  <span className="text-[#8A8277] tabular-nums">{cat.items?.length || 0}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Dish Detail Editorial Modal / Sheet */}
      {inspectedItem && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setInspectedItem(null)}
        >
          <div
            className="bg-white rounded-t-3xl sm:rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative aspect-[16/10] w-full bg-[#EFECE6]">
              <img
                src={resolveDishImage(inspectedItem.item)}
                alt={inspectedItem.item.name}
                onError={(e) => {
                  if (e.currentTarget.src !== DEFAULT_DISH_IMAGE) {
                    e.currentTarget.src = DEFAULT_DISH_IMAGE;
                  }
                }}
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => setInspectedItem(null)}
                className="absolute top-4 right-4 p-2 rounded-full bg-black/60 hover:bg-black/80 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="absolute top-4 left-4 flex items-center gap-2">
                <DietaryIcon type={inspectedItem.item.dietaryType} />
                {inspectedItem.item.preparationTimeMinutes && (
                  <span className="px-2.5 py-0.5 rounded-full bg-black/60 text-white text-[11px] font-medium inline-flex items-center gap-1">
                    <Timer className="w-3 h-3" /> {inspectedItem.item.preparationTimeMinutes} min prep
                  </span>
                )}
              </div>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[#8A8277]">
                  {inspectedItem.categoryName}
                </p>
                <h3 className="font-editorial text-2xl text-[#141413] mt-0.5">
                  {inspectedItem.item.name}
                </h3>
                {inspectedItem.item.description && (
                  <p className="text-xs text-[#6F6A62] leading-relaxed mt-2">
                    {inspectedItem.item.description}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#EAE5DC]">
                <div className="inline-flex items-center gap-3 px-3 py-2 rounded-full bg-[#FAF8F5] border border-[#E5DFD5]">
                  <button
                    type="button"
                    onClick={() => setModalQty((q) => Math.max(1, q - 1))}
                    className="p-1 text-[#141413] cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="text-sm font-extrabold tabular-nums min-w-[18px] text-center">
                    {modalQty}
                  </span>
                  <button
                    type="button"
                    onClick={() => setModalQty((q) => q + 1)}
                    className="p-1 text-[#FF334B] cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={!inspectedItem.item.isAvailable || restaurant.isAcceptingOrders === false}
                  onClick={() => {
                    addItem(inspectedItem.item, modalQty);
                    setInspectedItem(null);
                    notify(`Added ${modalQty} × ${inspectedItem.item.name} to order`);
                  }}
                  className="flex-1 py-3 px-5 rounded-full bg-[#141413] hover:bg-[#FF334B] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-40"
                >
                  Add to Order · ₹{((inspectedItem.item.basePricePaise * modalQty) / 100).toFixed(0)}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Slide-Over Cart & Checkout Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex justify-end">
          <div className="w-full max-w-md bg-[#FAF8F5] h-full overflow-y-auto p-5 flex flex-col justify-between gap-5 animate-slide-in-right">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-[#E9E4DC] pb-3.5">
                <div>
                  <h2 className="font-editorial text-2xl text-[#141413]">
                    {isQrTableSession ? `Table ${tableNo} Order` : 'Your Order'}
                  </h2>
                  <p className="text-xs text-[#787166]">{restaurant.name}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setCartOpen(false)}
                  className="p-2 rounded-full hover:bg-white text-[#6F6A62] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {cartEntries.length === 0 ? (
                <div className="py-16 text-center space-y-2">
                  <ShoppingBag className="w-8 h-8 text-[#B5AEA4] mx-auto" />
                  <p className="font-editorial text-lg text-[#141413]">Your bag is empty</p>
                  <p className="text-xs text-[#787166]">
                    Explore the menu photography and add dishes to your table order.
                  </p>
                </div>
              ) : (
                <>
                  {/* Cart Items */}
                  <div className="space-y-2.5">
                    {cartEntries.map(({ item, quantity }) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-white border border-[#EAE5DC]"
                      >
                        <img
                          src={resolveDishImage(item)}
                          alt={item.name}
                          className="w-12 h-12 rounded-xl object-cover shrink-0 border border-[#EAE5DC]"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <DietaryIcon type={item.dietaryType} />
                            <p className="text-xs font-bold text-[#141413] truncate">
                              {item.name}
                            </p>
                          </div>
                          <p className="text-xs font-semibold text-[#6F6A62] tabular-nums mt-0.5">
                            ₹{((item.basePricePaise * quantity) / 100).toFixed(0)}
                          </p>
                        </div>
                        <div className="inline-flex items-center gap-2 bg-[#FAF8F5] border border-[#E5DFD5] rounded-full px-2.5 py-1">
                          <button
                            type="button"
                            onClick={() => decrementItem(item.id)}
                            className="text-[#4E4A44] cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="text-xs font-bold tabular-nums">{quantity}</span>
                          <button
                            type="button"
                            onClick={() => addItem(item)}
                            className="text-[#FF334B] cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Coupon Code */}
                  <div className="p-3.5 rounded-2xl bg-white border border-[#EAE5DC] space-y-2">
                    <label className="text-xs font-bold text-[#141413] flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-[#FF334B]" /> Apply Coupon
                    </label>
                    <div className="flex gap-2">
                      <input
                        value={couponCode}
                        onChange={(e) => setCouponCode(e.target.value)}
                        placeholder="e.g. WELCOME50"
                        className="flex-1 px-3 py-2 rounded-xl border border-[#E5DFD5] bg-[#FAF8F5] text-xs uppercase focus:outline-none focus:border-[#141413]"
                      />
                      <button
                        type="button"
                        onClick={handleApplyCoupon}
                        className="px-4 py-2 rounded-xl bg-[#141413] text-white text-xs font-bold cursor-pointer"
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
                    <p className="text-xs font-bold text-[#141413]">Order Mode</p>
                    {isQrTableSession ? (
                      <div className="p-3.5 rounded-2xl bg-[#141413] text-white text-xs font-bold flex items-center justify-between">
                        <span>Dine-In · Table {tableNo}</span>
                        <span className="text-[#FF334B]">QR Verified</span>
                      </div>
                    ) : (
                      <div className="grid grid-cols-3 gap-2">
                        {restaurant.isDineInEnabled && (
                          <button
                            type="button"
                            onClick={() => setFulfilmentType('DINE_IN')}
                            className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                              fulfilmentType === 'DINE_IN'
                                ? 'bg-[#141413] text-white border-[#141413]'
                                : 'bg-white text-[#4E4A44] border-[#E5DFD5]'
                            }`}
                          >
                            Dine-In
                          </button>
                        )}
                        {restaurant.isTakeawayEnabled && (
                          <button
                            type="button"
                            onClick={() => setFulfilmentType('TAKEAWAY')}
                            className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                              fulfilmentType === 'TAKEAWAY'
                                ? 'bg-[#141413] text-white border-[#141413]'
                                : 'bg-white text-[#4E4A44] border-[#E5DFD5]'
                            }`}
                          >
                            Takeaway
                          </button>
                        )}
                        {restaurant.isDeliveryEnabled && (
                          <button
                            type="button"
                            onClick={() => setFulfilmentType('DELIVERY')}
                            className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                              fulfilmentType === 'DELIVERY'
                                ? 'bg-[#141413] text-white border-[#141413]'
                                : 'bg-white text-[#4E4A44] border-[#E5DFD5]'
                            }`}
                          >
                            Delivery
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Guest Info & Payment */}
                  <form id="web-checkout-form" onSubmit={handlePlaceOrder} className="space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#6F6A62] mb-1">
                          Your Name *
                        </label>
                        <input
                          required
                          value={guestName}
                          onChange={(e) => setGuestName(e.target.value)}
                          placeholder="Rahul Sharma"
                          className="w-full px-3 py-2 rounded-xl border border-[#E5DFD5] bg-white text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#6F6A62] mb-1">
                          Phone Number *
                        </label>
                        <input
                          required
                          value={guestPhone}
                          onChange={(e) => setGuestPhone(e.target.value)}
                          placeholder="9876543210"
                          className="w-full px-3 py-2 rounded-xl border border-[#E5DFD5] bg-white text-xs"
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
                          className="w-full px-3 py-2 rounded-xl border border-[#E5DFD5] bg-white text-xs"
                        />
                        <input
                          value={deliveryPin}
                          onChange={(e) => setDeliveryPin(e.target.value)}
                          placeholder="PIN Code (e.g. 560001)"
                          className="w-full px-3 py-2 rounded-xl border border-[#E5DFD5] bg-white text-xs"
                        />
                      </div>
                    )}

                    <div className="space-y-2 pt-1">
                      <p className="text-xs font-bold text-[#141413]">Payment Method</p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setPaymentMethod('ONLINE_RAZORPAY')}
                          className={`py-2.5 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 cursor-pointer ${
                            paymentMethod === 'ONLINE_RAZORPAY'
                              ? 'bg-[#141413] text-white border-[#141413]'
                              : 'bg-white text-[#4E4A44] border-[#E5DFD5]'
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
                              ? 'bg-[#141413] text-white border-[#141413]'
                              : 'bg-white text-[#4E4A44] border-[#E5DFD5]'
                          }`}
                        >
                          <Banknote className="w-3.5 h-3.5" />
                          {fulfilmentType === 'DELIVERY' ? 'Cash on Delivery' : 'Pay Cash'}
                        </button>
                      </div>
                      {paymentMethod === 'ONLINE_RAZORPAY' && (
                        <p className="text-[11px] text-[#787166] leading-snug">
                          Supports UPI, Cards, Wallets &amp; Netbanking. On desktop browsers, use UPI ID (<span className="font-mono">success@razorpay</span>), Card, or Wallet instead of mobile app links.
                        </p>
                      )}
                    </div>
                  </form>
                </>
              )}
            </div>

            {cartEntries.length > 0 && (
              <div className="bg-white rounded-2xl border border-[#EAE5DC] p-4 space-y-2">
                <div className="flex justify-between text-xs text-[#6F6A62] tabular-nums">
                  <span>Items Subtotal</span>
                  <span>₹{(subtotalPaise / 100).toFixed(0)}</span>
                </div>
                {deliveryFeePaise > 0 && (
                  <div className="flex justify-between text-xs text-[#6F6A62] tabular-nums">
                    <span>Delivery Fee</span>
                    <span>₹{(deliveryFeePaise / 100).toFixed(0)}</span>
                  </div>
                )}
                {platformFeePaise > 0 && (
                  <div className="flex justify-between text-xs text-[#6F6A62] tabular-nums">
                    <span>Platform Fee</span>
                    <span>₹{(platformFeePaise / 100).toFixed(0)}</span>
                  </div>
                )}
                {taxPaise > 0 && (
                  <div className="flex justify-between text-xs text-[#6F6A62] tabular-nums">
                    <span>Taxes &amp; GST</span>
                    <span>₹{(taxPaise / 100).toFixed(0)}</span>
                  </div>
                )}
                {couponDiscountPaise > 0 && (
                  <div className="flex justify-between text-xs text-emerald-700 font-semibold tabular-nums">
                    <span>Coupon Discount</span>
                    <span>-₹{(couponDiscountPaise / 100).toFixed(0)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-extrabold text-[#141413] pt-2 border-t border-[#EAE5DC] tabular-nums">
                  <span>Total Payable</span>
                  <span>₹{(payablePaise / 100).toFixed(0)}</span>
                </div>
                <button
                  type="submit"
                  form="web-checkout-form"
                  disabled={submitting}
                  className="w-full mt-1 py-3 rounded-full bg-[#FF334B] hover:bg-[#E2263C] text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Confirming Order...
                    </>
                  ) : (
                    <>Place Order · ₹{(payablePaise / 100).toFixed(0)}</>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Live Kitchen Order Tracking & Table Tab Modal */}
      {trackingOpen && activeOrder && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-fade-in-up">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold text-[#FF334B] uppercase tracking-[0.14em]">
                  Live Kitchen Status
                </p>
                <h3 className="font-editorial text-2xl text-[#141413] mt-0.5">
                  Order #{activeOrder.orderNumber}
                </h3>
                <p className="text-xs text-[#6F6A62]">
                  Status: <span className="font-bold text-[#141413]">{activeOrder.status}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDisclaimerOpen(true)}
                className="text-right cursor-pointer"
              >
                <span className="text-xs font-bold text-[#FF334B] inline-flex items-center">
                  Time Guarantee <ChevronRight className="w-3.5 h-3.5" />
                </span>
                <span className="block text-[11px] italic text-[#8A8277]">Not Applicable</span>
              </button>
            </div>

            {/* 4-step Minimalist Editorial Progress */}
            <div className="grid grid-cols-4 gap-2 pt-1">
              {ORDER_STEPS.map((step, idx) => {
                const done = idx <= activeStepIdx;
                return (
                  <div key={step.key} className="space-y-1.5 text-center">
                    <div
                      className={`h-1.5 rounded-full transition-colors ${
                        done ? 'bg-[#141413]' : 'bg-[#EAE5DC]'
                      }`}
                    />
                    <p
                      className={`text-[10px] font-bold uppercase tracking-wide ${
                        done ? 'text-[#141413]' : 'text-[#A0998F]'
                      }`}
                    >
                      {step.label}
                    </p>
                  </div>
                );
              })}
            </div>

            {activeOrder.pickupCode && (
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Ticket className="w-5 h-5 text-emerald-700" />
                  <div>
                    <p className="text-[10px] font-bold text-emerald-700 uppercase">
                      Token Number
                    </p>
                    <p className="text-xl font-black text-emerald-900 tabular-nums">
                      {activeOrder.pickupCode}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-emerald-700">Show at counter</span>
              </div>
            )}

            {(activeOrder.status === 'ACCEPTED' || activeOrder.status === 'PREPARING') && (
              <div className="p-3.5 rounded-2xl bg-[#FAF8F5] border border-[#E9E4DC] flex items-center justify-between">
                <div className="flex items-center gap-2 text-[#141413] text-xs font-bold">
                  <ChefHat className="w-4 h-4 text-[#FF334B]" />
                  Kitchen preparing your order
                </div>
                <span className="font-mono font-black text-sm text-[#141413]">
                  {prepMM}:{prepSS}
                </span>
              </div>
            )}

            {/* Bill Split-Up */}
            <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#EAE5DC] space-y-1.5 text-xs tabular-nums">
              <div className="flex justify-between text-[#6F6A62]">
                <span>Items Subtotal</span>
                <span>₹{((activeOrder.subtotalPaise ?? activeOrder.totalAmountPaise) / 100).toFixed(0)}</span>
              </div>
              {(activeOrder.deliveryFeePaise || 0) > 0 && (
                <div className="flex justify-between text-[#6F6A62]">
                  <span>Delivery Fee</span>
                  <span>₹{((activeOrder.deliveryFeePaise || 0) / 100).toFixed(0)}</span>
                </div>
              )}
              {(activeOrder.platformFeePaise || 0) > 0 && (
                <div className="flex justify-between text-[#6F6A62]">
                  <span>Platform Fee</span>
                  <span>₹{((activeOrder.platformFeePaise || 0) / 100).toFixed(0)}</span>
                </div>
              )}
              {(activeOrder.taxPaise || 0) > 0 && (
                <div className="flex justify-between text-[#6F6A62]">
                  <span>Taxes &amp; GST</span>
                  <span>₹{((activeOrder.taxPaise || 0) / 100).toFixed(0)}</span>
                </div>
              )}
              {(activeOrder.discountPaise || 0) > 0 && (
                <div className="flex justify-between text-emerald-700 font-semibold">
                  <span>Coupon Discount</span>
                  <span>-₹{((activeOrder.discountPaise || 0) / 100).toFixed(0)}</span>
                </div>
              )}
              <div className="flex justify-between font-extrabold text-[#141413] pt-2 border-t border-[#E5DFD5]">
                <span>Total Paid</span>
                <span>₹{(activeOrder.totalAmountPaise / 100).toFixed(0)}</span>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => setTrackingOpen(false)}
                className="w-full py-3 rounded-full bg-[#141413] hover:bg-black text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#FF334B]" />
                {isQrTableSession
                  ? `Order More for Table ${tableNo}`
                  : 'Order More Items'}
              </button>

              {isQrTableSession && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={alertSending}
                    onClick={() => handleTableAlert('CALL_WAITER')}
                    className="py-2.5 rounded-full border border-[#E5DFD5] hover:bg-[#FAF8F5] text-[#141413] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <BellRing className="w-3.5 h-3.5 text-amber-600" />
                    Call Server
                  </button>
                  <button
                    type="button"
                    disabled={alertSending}
                    onClick={() => handleTableAlert('REQUEST_BILL')}
                    className="py-2.5 rounded-full border border-[#FF334B]/30 bg-rose-50 hover:bg-rose-100 text-[#FF334B] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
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
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-3 shadow-2xl">
            <h3 className="font-editorial text-xl text-[#141413]">
              Time Guarantee Disclaimer
            </h3>
            <p className="text-xs text-[#6F6A62] leading-relaxed">
              Preparation and delivery durations are best-effort estimates based on live kitchen load and route conditions. Time Guarantee is <strong>Not Applicable</strong> for Dine-In, Takeaway, peak-hour surges, weather/traffic disruptions, or multi-item customised orders. Delays do not automatically qualify for refunds or fee waivers.
            </p>
            <button
              type="button"
              onClick={() => setDisclaimerOpen(false)}
              className="w-full py-2.5 rounded-full bg-[#141413] text-white text-xs font-bold cursor-pointer"
            >
              Understood
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
