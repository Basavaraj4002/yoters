'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  MapPin,
  Clock,
  QrCode,
  ShoppingBag,
  Truck,
  Sparkles,
  ArrowRight,
  ChefHat,
  Sliders,
  CheckCircle2,
  UtensilsCrossed,
  Star,
  Store,
  Smartphone,
  Tag,
} from 'lucide-react';

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || '/api/v1';

interface PublicRestaurant {
  id: string;
  name: string;
  slug: string;
  addressLine1?: string;
  city?: string;
  postalCode?: string;
  cuisines?: string[];
  menuItemNames?: string[];
  bannerUrl?: string | null;
  rating?: number | null;
  avgPrepMinutes?: number | null;
  minPricePaise?: number | null;
  isPureVeg?: boolean;
  isOpen?: boolean;
  featuredItem?: {
    name: string;
    basePricePaise: number;
    imageUrl?: string | null;
  } | null;
}

interface CmsCategory {
  id: string;
  name: string;
  imageUrl?: string | null;
  isActive?: boolean;
}

interface CmsPromo {
  id: string;
  code: string;
  title: string;
}

export default function YotersLandingPage() {
  const [restaurants, setRestaurants] = useState<PublicRestaurant[]>([]);
  const [categories, setCategories] = useState<CmsCategory[]>([]);
  const [promotions, setPromotions] = useState<CmsPromo[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [onlyPureVeg, setOnlyPureVeg] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadLiveDiscovery() {
      try {
        const [restRes, hpRes] = await Promise.all([
          fetch(`${API_BASE}/restaurants/public?page=1&limit=30`).then((r) =>
            r.json(),
          ),
          fetch(`${API_BASE}/public/homepage`)
            .then((r) => r.json())
            .catch(() => null),
        ]);

        if (!active) return;

        const restList = Array.isArray(restRes?.data?.data)
          ? restRes.data.data
          : Array.isArray(restRes?.data)
            ? restRes.data
            : Array.isArray(restRes)
              ? restRes
              : [];
        setRestaurants(restList);

        const hp = hpRes?.data || hpRes;
        if (hp && typeof hp === 'object') {
          const merged = new Map<string, CmsCategory>();
          for (const item of [
            ...(Array.isArray(hp.categories) ? hp.categories : []),
            ...(Array.isArray(hp.cuisines) ? hp.cuisines : []),
          ]) {
            if (item?.isActive === false) continue;
            const name = String(item?.name || '').trim();
            if (!name) continue;
            const key = name.toLowerCase();
            const existing = merged.get(key);
            if (!existing || (!existing.imageUrl && item.imageUrl)) {
              merged.set(key, {
                id: item.id || key,
                name,
                imageUrl: item.imageUrl || null,
              });
            }
          }
          setCategories(Array.from(merged.values()));
          if (Array.isArray(hp.promotions)) {
            setPromotions(hp.promotions);
          }
        }
      } catch {
        // Keep graceful empty state if backend is not running
      } finally {
        if (active) setLoading(false);
      }
    }
    loadLiveDiscovery();
    return () => {
      active = false;
    };
  }, []);

  const filteredRestaurants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const cat = selectedCategory?.toLowerCase() || '';
    return restaurants.filter((r) => {
      const matchSearch =
        !q ||
        r.name.toLowerCase().includes(q) ||
        (r.addressLine1 || '').toLowerCase().includes(q) ||
        (r.cuisines || []).some((c) => c.toLowerCase().includes(q)) ||
        (r.menuItemNames || []).some((m) => m.toLowerCase().includes(q));

      const matchCategory =
        !cat ||
        (r.cuisines || []).some((c) => c.toLowerCase().includes(cat)) ||
        (r.menuItemNames || []).some((m) => m.toLowerCase().includes(cat)) ||
        r.name.toLowerCase().includes(cat);

      const matchVeg = !onlyPureVeg || Boolean(r.isPureVeg);
      return matchSearch && matchCategory && matchVeg;
    });
  }, [restaurants, searchQuery, selectedCategory, onlyPureVeg]);

  const featuredSpotlight = restaurants.slice(0, 3);

  return (
    <div className="min-h-screen flex flex-col bg-[#FDFBF9] text-[#1F242B]">
      {/* Sticky Navigation */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-stone-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-18 py-2.5 flex items-center justify-between gap-4">
          <a href="#top" className="flex items-center gap-3 shrink-0 group">
            <img
              src="/yoters-logo.png"
              alt="Yoters — Skip the Queue"
              className="h-12 w-auto object-contain transition-transform group-hover:scale-[1.03]"
            />
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-semibold text-stone-600">
            <a href="#restaurants" className="hover:text-[#FF334B] transition-colors">
              Restaurants
            </a>
            <a href="#how-it-works" className="hover:text-[#FF334B] transition-colors">
              How It Works
            </a>
            <a href="#ecosystem" className="hover:text-[#FF334B] transition-colors">
              Portals
            </a>
            <a href="#partners" className="hover:text-[#FF334B] transition-colors">
              For Restaurants
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <a
              href="http://localhost:3003"
              target="_blank"
              rel="noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-200 bg-white text-xs font-bold text-[#1F242B] hover:border-[#FF334B] hover:text-[#FF334B] transition-colors"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>QR Dine-In</span>
            </a>
            <a
              href="#restaurants"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FF334B] hover:bg-[#D91F36] text-white text-xs font-bold shadow-sm transition-colors"
            >
              <span>Explore Bengaluru</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section id="top" className="relative overflow-hidden border-b border-stone-200/70">
        <div
          aria-hidden
          className="absolute -top-28 -right-24 w-[460px] h-[460px] rounded-full bg-[#FF334B]/10 blur-3xl pointer-events-none"
        />
        <div
          aria-hidden
          className="absolute -bottom-32 -left-24 w-[380px] h-[380px] rounded-full bg-amber-400/10 blur-3xl pointer-events-none"
        />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20 grid lg:grid-cols-12 gap-10 items-center relative">
          {/* Left Copy & Search */}
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FF334B]/10 border border-[#FF334B]/20 text-[#FF334B] text-xs font-extrabold tracking-wider uppercase">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Skip the Queue · Bengaluru</span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-black tracking-tight leading-[1.08] text-[#1F242B]">
              Order Ahead, Scan to{' '}
              <span className="text-[#FF334B] italic font-serif">Dine In</span>, or
              Get Fast Delivery.
            </h1>

            <p className="text-base sm:text-lg text-stone-600 max-w-2xl leading-relaxed">
              From iconic Bengaluru tiffin rooms like{' '}
              <span className="font-semibold text-[#1F242B]">MTR</span> and{' '}
              <span className="font-semibold text-[#1F242B]">Vidyarthi Bhavan</span>{' '}
              to <span className="font-semibold text-[#1F242B]">Meghana Foods</span>,{' '}
              <span className="font-semibold text-[#1F242B]">Brik Oven</span>, and{' '}
              <span className="font-semibold text-[#1F242B]">Toit</span> — order from
              one unified platform with zero waiting.
            </p>

            {/* Live Search Bar */}
            <div className="bg-white p-2 rounded-2xl border border-stone-200 shadow-lg shadow-stone-900/5 flex flex-col sm:flex-row gap-2 max-w-2xl">
              <div className="flex items-center gap-2 px-3 py-2 sm:border-r border-stone-200 text-xs font-bold text-[#1F242B] shrink-0">
                <MapPin className="w-4 h-4 text-[#FF334B]" />
                <span>Bengaluru</span>
              </div>
              <div className="flex-1 flex items-center gap-2 px-2">
                <Search className="w-4 h-4 text-stone-400 shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search biryani, masala dosa, pizza, or restaurant..."
                  className="w-full py-2 text-sm bg-transparent focus:outline-none placeholder:text-stone-400"
                />
              </div>
              <a
                href="#restaurants"
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#FF334B] hover:bg-[#D91F36] text-white text-sm font-bold transition-colors shrink-0"
              >
                <span>Find Food</span>
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>

            {/* Live Promo Pills */}
            {promotions.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-stone-500">Live Offers:</span>
                {promotions.slice(0, 3).map((p) => (
                  <span
                    key={p.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-xs font-bold"
                  >
                    <Tag className="w-3 h-3 text-blue-600" />
                    <span>
                      {p.title} · <span className="font-mono">{p.code}</span>
                    </span>
                  </span>
                ))}
              </div>
            )}

            {/* Stats Row */}
            <div className="grid grid-cols-3 gap-4 pt-2 max-w-lg">
              <div>
                <p className="text-2xl font-black text-[#1F242B]">
                  {restaurants.length > 0 ? `${restaurants.length}+` : '20+'}
                </p>
                <p className="text-xs font-medium text-stone-500">
                  Bengaluru Kitchens
                </p>
              </div>
              <div>
                <p className="text-2xl font-black text-[#FF334B]">3 Modes</p>
                <p className="text-xs font-medium text-stone-500">
                  Dine-In · Pickup · Delivery
                </p>
              </div>
              <div>
                <p className="text-2xl font-black text-emerald-600">0 Min</p>
                <p className="text-xs font-medium text-stone-500">
                  Queue Waiting Time
                </p>
              </div>
            </div>
          </div>

          {/* Right Brand & Live Spotlight Card */}
          <div className="lg:col-span-5">
            <div className="bg-white rounded-3xl border border-stone-200/90 shadow-2xl shadow-stone-900/10 p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-stone-100 pb-4">
                <div className="flex items-center gap-3">
                  <img
                    src="/yoters-logo.png"
                    alt="Yoters Penguin Chef"
                    className="h-14 w-auto object-contain"
                  />
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-extrabold">
                  ● LIVE IN BENGALURU
                </span>
              </div>

              <div className="space-y-3">
                <p className="text-xs font-extrabold uppercase tracking-wider text-stone-400">
                  Popular Right Now
                </p>
                {featuredSpotlight.length > 0 ? (
                  featuredSpotlight.map((r) => (
                    <a
                      key={r.id}
                      href="#restaurants"
                      onClick={() => setSearchQuery(r.name)}
                      className="flex items-center gap-3 p-2.5 rounded-2xl border border-stone-100 hover:border-[#FF334B]/40 hover:bg-rose-50/30 transition-all"
                    >
                      <div className="w-14 h-14 rounded-xl overflow-hidden bg-stone-100 shrink-0 flex items-center justify-center">
                        {r.featuredItem?.imageUrl || r.bannerUrl ? (
                          <img
                            src={r.featuredItem?.imageUrl || r.bannerUrl || ''}
                            alt={r.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <UtensilsCrossed className="w-5 h-5 text-stone-400" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-extrabold text-[#1F242B] truncate">
                          {r.name}
                        </p>
                        <p className="text-xs text-stone-500 truncate">
                          {r.featuredItem?.name ||
                            (r.cuisines || []).join(', ') ||
                            r.addressLine1}
                        </p>
                      </div>
                      <span className="px-2 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold shrink-0">
                        {r.avgPrepMinutes ? `${r.avgPrepMinutes}m` : 'Open'}
                      </span>
                    </a>
                  ))
                ) : (
                  <div className="p-4 rounded-2xl bg-stone-50 text-xs text-stone-500 text-center">
                    Start the NestJS backend (`localhost:3000`) to stream live
                    Bengaluru restaurants here.
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <a
                  href="http://localhost:3003"
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#1F242B] text-white text-xs font-bold hover:bg-stone-800 transition-colors"
                >
                  <QrCode className="w-3.5 h-3.5 text-[#FF334B]" />
                  <span>Try QR Ordering</span>
                </a>
                <a
                  href="http://localhost:3001"
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-stone-200 text-[#1F242B] text-xs font-bold hover:bg-stone-50 transition-colors"
                >
                  <Store className="w-3.5 h-3.5 text-[#FF334B]" />
                  <span>Partner Portal</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live Bengaluru Restaurants & Categories Section */}
      <section id="restaurants" className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-14 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#FF334B]">
              Live Database Discovery
            </p>
            <h2 className="text-2xl sm:text-3xl font-black text-[#1F242B] mt-1">
              Explore Bengaluru Restaurants
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setOnlyPureVeg((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                onlyPureVeg
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                  : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
              }`}
            >
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
              <span>Pure Veg Only</span>
            </button>
            {(selectedCategory || searchQuery || onlyPureVeg) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory(null);
                  setSearchQuery('');
                  setOnlyPureVeg(false);
                }}
                className="px-3.5 py-2 rounded-xl border border-stone-200 bg-white text-xs font-bold text-[#FF334B] hover:bg-rose-50 cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>
        </div>

        {/* Category Circles Strip */}
        {categories.length > 0 && (
          <div className="flex items-center gap-4 overflow-x-auto scrollbar-none pb-2">
            <button
              type="button"
              onClick={() => setSelectedCategory(null)}
              className={`flex flex-col items-center gap-2 pb-2 border-b-2 shrink-0 cursor-pointer transition-colors ${
                selectedCategory === null
                  ? 'border-[#FF334B] text-[#1F242B]'
                  : 'border-transparent text-stone-500'
              }`}
            >
              <div
                className={`w-16 h-16 rounded-full border-2 flex items-center justify-center bg-white ${
                  selectedCategory === null
                    ? 'border-[#FF334B]'
                    : 'border-stone-200'
                }`}
              >
                <UtensilsCrossed className="w-6 h-6 text-[#FF334B]" />
              </div>
              <span className="text-xs font-bold">All</span>
            </button>

            {categories.map((cat) => {
              const isSelected = selectedCategory === cat.name;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() =>
                    setSelectedCategory(isSelected ? null : cat.name)
                  }
                  className={`flex flex-col items-center gap-2 pb-2 border-b-2 shrink-0 cursor-pointer transition-colors ${
                    isSelected
                      ? 'border-[#FF334B] text-[#1F242B]'
                      : 'border-transparent text-stone-500 hover:text-[#1F242B]'
                  }`}
                >
                  <div
                    className={`w-16 h-16 rounded-full overflow-hidden border-2 bg-white flex items-center justify-center ${
                      isSelected ? 'border-[#FF334B]' : 'border-stone-200'
                    }`}
                  >
                    {cat.imageUrl ? (
                      <img
                        src={cat.imageUrl}
                        alt={cat.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <UtensilsCrossed className="w-5 h-5 text-stone-400" />
                    )}
                  </div>
                  <span className="text-xs font-bold max-w-[76px] truncate">
                    {cat.name}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Restaurant Cards Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-72 rounded-2xl bg-stone-200/70 animate-pulse"
              />
            ))}
          </div>
        ) : filteredRestaurants.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredRestaurants.map((r) => {
              const photo = r.featuredItem?.imageUrl || r.bannerUrl;
              return (
                <div
                  key={r.id}
                  className="group bg-white rounded-2xl border border-stone-200/90 overflow-hidden shadow-xs hover:shadow-xl hover:border-stone-300 transition-all flex flex-col"
                >
                  <div className="relative h-48 bg-stone-100 overflow-hidden">
                    {photo ? (
                      <img
                        src={photo}
                        alt={r.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-rose-50">
                        <UtensilsCrossed className="w-8 h-8 text-[#FF334B]" />
                      </div>
                    )}
                    {r.featuredItem && (
                      <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-black/70 backdrop-blur-xs text-white text-[11px] font-bold">
                        {r.featuredItem.name} · ₹
                        {Math.round(r.featuredItem.basePricePaise / 100)}
                      </span>
                    )}
                    {r.isPureVeg && (
                      <span className="absolute top-3 right-3 px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-extrabold">
                        PURE VEG
                      </span>
                    )}
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-base font-extrabold text-[#1F242B] leading-snug">
                          {r.name}
                        </h3>
                        <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[11px] font-extrabold shrink-0">
                          {r.rating ? (
                            <>
                              <Star className="w-3 h-3 fill-current" />
                              <span>{r.rating.toFixed(1)}</span>
                            </>
                          ) : (
                            'NEW'
                          )}
                        </span>
                      </div>
                      <p className="text-xs text-stone-500 mt-1 line-clamp-1">
                        {(r.cuisines || []).join(', ')}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-stone-100 flex items-center justify-between text-xs text-stone-500">
                      <span className="inline-flex items-center gap-1 truncate max-w-[65%]">
                        <MapPin className="w-3.5 h-3.5 text-[#FF334B] shrink-0" />
                        <span className="truncate">
                          {r.addressLine1 || r.city || 'Bengaluru'}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1 font-bold text-emerald-700 shrink-0">
                        <Clock className="w-3.5 h-3.5" />
                        <span>
                          {r.avgPrepMinutes ? `${r.avgPrepMinutes} min` : '20 min'}
                        </span>
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center space-y-2">
            <p className="text-base font-bold text-[#1F242B]">
              No matching restaurants found
            </p>
            <p className="text-xs text-stone-500">
              Try clearing your search or category filter, or ensure the backend API is
              running on port 3000.
            </p>
          </div>
        )}
      </section>

      {/* How It Works ("Skip the Queue") */}
      <section id="how-it-works" className="bg-white border-y border-stone-200/80 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#FF334B]">
              One Platform · Three Ways to Order
            </p>
            <h2 className="text-3xl font-black text-[#1F242B]">
              Built to Help You Skip the Queue
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 rounded-2xl bg-[#FDFBF9] border border-stone-200 space-y-3">
              <div className="w-11 h-11 rounded-xl bg-[#FF334B]/10 text-[#FF334B] flex items-center justify-center">
                <QrCode className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-extrabold text-[#1F242B]">
                1. Scan QR &amp; Dine In
              </h3>
              <p className="text-sm text-stone-600 leading-relaxed">
                Sit at your table, scan the table QR code, browse live dietary-tagged
                menus, and send orders directly to the kitchen display.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-[#FDFBF9] border border-stone-200 space-y-3">
              <div className="w-11 h-11 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center">
                <ShoppingBag className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-extrabold text-[#1F242B]">
                2. Pre-Order Takeaway
              </h3>
              <p className="text-sm text-stone-600 leading-relaxed">
                Order from multiple restaurants in a single cart, apply verified promo
                coupons, and pick up your food hot with zero counter wait.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-[#FDFBF9] border border-stone-200 space-y-3">
              <div className="w-11 h-11 rounded-xl bg-emerald-600/10 text-emerald-600 flex items-center justify-center">
                <Truck className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-extrabold text-[#1F242B]">
                3. Neighborhood Delivery
              </h3>
              <p className="text-sm text-stone-600 leading-relaxed">
                GPS-powered nearby discovery with saved Home/Work addresses, live
                order tracking, and Razorpay or Cash checkout.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Ecosystem Portals */}
      <section id="ecosystem" className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-16 space-y-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#FF334B]">
              Connected Apps
            </p>
            <h2 className="text-3xl font-black text-[#1F242B] mt-1">
              The Complete Yoters Suite
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="p-5 rounded-2xl bg-white border border-stone-200 space-y-3">
            <Smartphone className="w-6 h-6 text-[#FF334B]" />
            <h3 className="text-base font-extrabold text-[#1F242B]">Customer App</h3>
            <p className="text-xs text-stone-500 leading-relaxed">
              Flutter mobile app with Light/Dark mode, endless discovery, maps,
              multi-restaurant cart, coupons &amp; live tracking.
            </p>
            <span className="inline-block text-[11px] font-bold text-stone-400">
              Android / iOS (Flutter)
            </span>
          </div>

          <a
            href="http://localhost:3003"
            target="_blank"
            rel="noreferrer"
            className="p-5 rounded-2xl bg-white border border-stone-200 hover:border-[#FF334B] transition-colors space-y-3 group"
          >
            <QrCode className="w-6 h-6 text-[#FF334B]" />
            <h3 className="text-base font-extrabold text-[#1F242B] group-hover:text-[#FF334B]">
              QR Table Ordering
            </h3>
            <p className="text-xs text-stone-500 leading-relaxed">
              Instant browser-based table ordering with OTP login and live kitchen
              status updates.
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#FF334B]">
              Open Port 3003 <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </a>

          <a
            href="http://localhost:3001"
            target="_blank"
            rel="noreferrer"
            className="p-5 rounded-2xl bg-white border border-stone-200 hover:border-[#FF334B] transition-colors space-y-3 group"
          >
            <ChefHat className="w-6 h-6 text-[#FF334B]" />
            <h3 className="text-base font-extrabold text-[#1F242B] group-hover:text-[#FF334B]">
              Restaurant KDS
            </h3>
            <p className="text-xs text-stone-500 leading-relaxed">
              Live Kitchen Display System, menu 86&apos;ing, table QR generator, and
              payout settlements.
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#FF334B]">
              Open Port 3001 <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </a>

          <a
            href="http://localhost:3002"
            target="_blank"
            rel="noreferrer"
            className="p-5 rounded-2xl bg-white border border-stone-200 hover:border-[#FF334B] transition-colors space-y-3 group"
          >
            <Sliders className="w-6 h-6 text-[#FF334B]" />
            <h3 className="text-base font-extrabold text-[#1F242B] group-hover:text-[#FF334B]">
              Admin Theme Studio
            </h3>
            <p className="text-xs text-stone-500 leading-relaxed">
              Real-time CMS banners, category circles, promotions, finance ledger,
              and image-to-theme studio.
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#FF334B]">
              Open Port 3002 <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </a>
        </div>
      </section>

      {/* Partner CTA Banner */}
      <section id="partners" className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pb-16">
        <div className="rounded-3xl bg-[#1F242B] text-white p-8 sm:p-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8 overflow-hidden relative">
          <div className="space-y-3 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#FF334B]">
              <CheckCircle2 className="w-4 h-4" />
              <span>Partner With Yoters</span>
            </span>
            <h2 className="text-2xl sm:text-3xl font-black">
              Run Your Kitchen Faster With Zero Queue Friction
            </h2>
            <p className="text-sm text-stone-300 leading-relaxed">
              Manage dine-in QR tables, takeaway pickups, delivery orders, menus, and
              automated Razorpay settlements from one dashboard.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <a
              href="http://localhost:3001"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#FF334B] hover:bg-[#D91F36] text-white text-sm font-bold transition-colors"
            >
              <span>Launch Partner KDS</span>
              <ArrowRight className="w-4 h-4" />
            </a>
            <a
              href="http://localhost:3002"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-sm font-bold transition-colors"
            >
              <span>Admin Studio</span>
            </a>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-stone-200 bg-white py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <img
              src="/yoters-logo.png"
              alt="Yoters Logo"
              className="h-10 w-auto object-contain"
            />
          </div>
          <p className="text-xs text-stone-500 text-center">
            Serving Bengaluru · Indiranagar · Koramangala · Church Street · Jayanagar ·
            Basavanagudi · Residency Road
          </p>
          <p className="text-xs text-stone-400">
            © {new Date().getFullYear()} Yoters. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
