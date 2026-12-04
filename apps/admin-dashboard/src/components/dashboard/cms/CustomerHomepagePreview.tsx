'use client';

import React, { useEffect, useState } from 'react';
import {
  Smartphone,
  Monitor,
  Search,
  MapPin,
  Star,
  ChevronDown,
  Zap,
  Bookmark,
  Home,
  ReceiptText,
  ShoppingBag,
  User,
  SlidersHorizontal,
  Map as MapIcon,
  Tag,
  UtensilsCrossed,
} from 'lucide-react';
import { API_BASE_URL } from '@/lib/api';

interface PreviewProps {
  sections?: any[];
  banners?: any[];
  categories?: any[];
  cuisines?: any[];
  featuredRestaurants?: any[];
  promotions?: any[];
  appContent?: Record<string, string>;
  theme?: Record<string, any>;
  mode?: 'desktop' | 'mobile';
  showControls?: boolean;
}

export function CustomerHomepagePreview({
  banners = [],
  categories = [],
  cuisines = [],
  featuredRestaurants = [],
  promotions = [],
  appContent = {},
  theme = {},
  mode: initialMode = 'mobile',
  showControls = true,
}: PreviewProps) {
  const [deviceMode, setDeviceMode] = useState<'desktop' | 'mobile'>(initialMode);
  const [vegOnly, setVegOnly] = useState(false);
  const [selectedCuisine, setSelectedCuisine] = useState<string | null>(null);
  const [liveRestaurants, setLiveRestaurants] = useState<any[]>([]);

  useEffect(() => {
    fetch(`${API_BASE_URL}/restaurants/public`)
      .then((r) => r.json())
      .then((json) => {
        const list = json?.data || json;
        if (Array.isArray(list)) {
          setLiveRestaurants(list);
        }
      })
      .catch(() => {});
  }, []);

  const searchPlaceholder =
    appContent.search_placeholder || 'Search "restaurant or dish"';

  const primaryColor = theme.primaryColor || '#E23744';
  const secondaryColor = theme.secondaryColor || '#24963F';
  const bgColor = theme.backgroundColor || '#F5F6F8';
  const surfaceColor = theme.surfaceColor || '#FFFFFF';
  const textPrimary = theme.textPrimaryColor || '#1C1C1C';
  const textSecondary = theme.textSecondaryColor || '#696969';
  const navActiveBg = theme.navActiveBgColor || '#2B2D33';
  const cardRadius = Number(theme.cardRadius ?? 20);
  const showVegToggle = theme.showVegToggle !== false;
  const showNearAndFast = theme.showNearAndFast !== false;
  const showMapView = theme.showMapView !== false;
  const showBanners = theme.showBanners !== false;
  const showPromotions = theme.showPromotions !== false;
  const showFeatured = theme.showFeatured !== false;
  const showCategoryStrip = theme.showCategoryStrip !== false;
  const categoryStyle = (theme.categoryStyle as string) || 'circle';
  const categoryImageSize = Number(theme.categoryImageSize ?? 64);
  const categoryShowImages = theme.categoryShowImages !== false;
  const backgroundImageUrl = (theme.backgroundImageUrl as string) || '';
  const backgroundImageOpacity = Number(theme.backgroundImageOpacity ?? 0.45);

  const activeBanners = banners.filter(
    (b) => b.status === 'ACTIVE' || b.status === 'SCHEDULED',
  );

  const cuisineTabs = Array.from(
    new Set([
      ...cuisines.filter((c) => c.isActive !== false).map((c) => c.name),
      ...liveRestaurants.flatMap((r) => r.cuisines || []),
    ]),
  );

  const filteredRestaurants = liveRestaurants.filter((r) => {
    const selectedLower = selectedCuisine?.toLowerCase() || '';
    const matchCuisine =
      !selectedCuisine ||
      (r.cuisines || []).some((c: string) => c.toLowerCase().includes(selectedLower)) ||
      (r.menuItemNames || []).some((m: string) => m.toLowerCase().includes(selectedLower)) ||
      String(r.name || '').toLowerCase().includes(selectedLower);
    const matchVeg = !vegOnly || r.hasVeg !== false;
    return matchCuisine && matchVeg;
  });

  return (
    <div className="flex flex-col h-full bg-slate-900/5 rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
      {/* Top Preview Control Bar */}
      {showControls && (
        <div className="bg-[#111622] text-white px-4 py-2.5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
            <span className="text-xs font-bold tracking-wide">
              Customer App Live Preview (Zomato UI)
            </span>
            <span className="text-[10px] text-slate-400 hidden sm:inline">
              (Real PostgreSQL + CMS data)
            </span>
          </div>

          <div className="flex items-center gap-1 bg-slate-800 p-1 rounded-lg">
            <button
              type="button"
              onClick={() => setDeviceMode('mobile')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold cursor-pointer transition-colors ${
                deviceMode === 'mobile'
                  ? 'bg-[#E23744] text-white shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Mobile App</span>
            </button>
            <button
              type="button"
              onClick={() => setDeviceMode('desktop')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold cursor-pointer transition-colors ${
                deviceMode === 'desktop'
                  ? 'bg-[#E23744] text-white shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>Wide</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Canvas Area */}
      <div className="flex-1 overflow-y-auto p-4 flex justify-center bg-slate-100/70">
        <div
          style={{ backgroundColor: bgColor }}
          className={`transition-all duration-300 shadow-xl flex flex-col relative ${
            deviceMode === 'mobile'
              ? 'w-[375px] rounded-[36px] border-[10px] border-slate-900 my-2 overflow-hidden h-[700px]'
              : 'w-full max-w-3xl rounded-2xl border border-slate-200/80 my-2 overflow-hidden min-h-[680px]'
          }`}
        >
          {backgroundImageUrl && (
            <div
              className="absolute inset-0 pointer-events-none bg-cover bg-center z-0"
              style={{
                backgroundImage: `url(${backgroundImageUrl})`,
                opacity: backgroundImageOpacity,
              }}
            />
          )}
          {/* Mobile Notch Bar */}
          {deviceMode === 'mobile' && (
            <div className="bg-slate-900 text-white px-6 py-1.5 flex items-center justify-between text-[11px] shrink-0 select-none">
              <span className="font-semibold">9:41</span>
              <div className="w-16 h-3.5 bg-slate-950 rounded-full mx-auto"></div>
              <span className="text-[10px]">5G</span>
            </div>
          )}

          {/* Scrollable App Body */}
          <div className="flex-1 overflow-y-auto pb-20">
            {/* Top White Header: Location + Search + VEG Toggle + Category Tabs + Filter Pills */}
            <div
              style={{
                backgroundColor: backgroundImageUrl
                  ? 'rgba(255,255,255,0.84)'
                  : surfaceColor,
              }}
              className="relative z-10 px-4 pt-3 pb-3 space-y-3 border-b border-slate-100 backdrop-blur-[2px]"
            >
              {/* Location Row */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <MapPin className="w-5 h-5 shrink-0" style={{ color: primaryColor }} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-0.5">
                      <span className="text-sm font-extrabold truncate" style={{ color: textPrimary }}>
                        {liveRestaurants[0]?.city || 'Bengaluru'}
                      </span>
                      <ChevronDown className="w-4 h-4 shrink-0" style={{ color: textPrimary }} />
                    </div>
                    <p className="text-[11px] truncate" style={{ color: textSecondary }}>
                      {liveRestaurants[0]?.state
                        ? `${liveRestaurants[0].city}, ${liveRestaurants[0].state}`
                        : 'Karnataka, India'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <ReceiptText className="w-4 h-4" style={{ color: textPrimary }} />
                  <div className="w-7 h-7 rounded-full bg-[#DCE7FE] text-[#1D4ED8] flex items-center justify-center text-xs font-extrabold">
                    A
                  </div>
                </div>
              </div>

              {/* Search Bar + VEG Toggle */}
              <div className="flex items-center gap-2.5">
                <div className="flex-1 flex items-center gap-2 bg-white border border-[#E8E8E8] rounded-xl px-3 py-2 shadow-xs">
                  <Search className="w-4 h-4 shrink-0" style={{ color: primaryColor }} />
                  <span className="text-xs truncate" style={{ color: textSecondary }}>
                    {searchPlaceholder}
                  </span>
                </div>
                {showVegToggle && (
                  <button
                    type="button"
                    onClick={() => setVegOnly((v) => !v)}
                    className="flex flex-col items-center shrink-0 cursor-pointer"
                  >
                    <span className="text-[9px] font-extrabold tracking-wider" style={{ color: textPrimary }}>
                      VEG
                    </span>
                    <div
                      className="w-8 h-4 rounded-full p-0.5 transition-colors"
                      style={{ backgroundColor: vegOnly ? secondaryColor : '#CBD5E1' }}
                    >
                      <div
                        className={`w-3 h-3 rounded-full bg-white transition-transform ${
                          vegOnly ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </div>
                  </button>
                )}
              </div>

              {/* Horizontal Category Strip (Admin-Controlled Circles / Square / Pill) */}
              {showCategoryStrip && (
                <div className="flex items-end gap-3 overflow-x-auto scrollbar-none border-b border-slate-100 -mx-4 px-4 pt-1">
                  {(() => {
                    const mergedMap = new Map<string, { id: string; name: string; imageUrl: string }>();
                    for (const item of [...categories, ...cuisines]) {
                      if (item.isActive === false) continue;
                      const key = String(item.name || '').trim().toLowerCase();
                      if (!key) continue;
                      const existing = mergedMap.get(key);
                      if (!existing || (!existing.imageUrl && item.imageUrl)) {
                        mergedMap.set(key, {
                          id: item.id || key,
                          name: item.name,
                          imageUrl: item.imageUrl || '',
                        });
                      }
                    }
                    const cmsList = Array.from(mergedMap.values());
                    const stripItems = [
                      { id: '__all__', name: 'All', imageUrl: '' },
                      ...(cmsList.length > 0
                        ? cmsList
                        : cuisineTabs.map((c) => ({ id: c, name: c, imageUrl: '' }))),
                    ];
                    return stripItems;
                  })().map((cat) => {
                    const isAll = cat.id === '__all__';
                    const isActive = isAll
                      ? selectedCuisine === null
                      : selectedCuisine === cat.name;
                    const imgRadius =
                      categoryStyle === 'circle'
                        ? '9999px'
                        : categoryStyle === 'pill'
                          ? '18px'
                          : '12px';
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() =>
                          setSelectedCuisine(
                            isAll ? null : selectedCuisine === cat.name ? null : cat.name,
                          )
                        }
                        style={{
                          borderBottomColor: isActive ? primaryColor : 'transparent',
                        }}
                        className="pb-2 flex flex-col items-center gap-1.5 shrink-0 border-b-[2.5px] transition-colors cursor-pointer min-w-[58px]"
                      >
                        {categoryShowImages && (
                          <div
                            style={{
                              width: `${Math.min(categoryImageSize, 56)}px`,
                              height: `${Math.min(categoryImageSize, 56)}px`,
                              borderRadius: imgRadius,
                              borderColor: isActive ? primaryColor : '#E5E7EB',
                            }}
                            className="overflow-hidden border bg-slate-50 flex items-center justify-center shrink-0"
                          >
                            {cat.imageUrl ? (
                              <img
                                src={cat.imageUrl}
                                alt={cat.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <UtensilsCrossed
                                className="w-4 h-4"
                                style={{ color: isActive ? primaryColor : '#94A3B8' }}
                              />
                            )}
                          </div>
                        )}
                        <span
                          className={`text-[11px] max-w-[68px] truncate ${
                            isActive ? 'font-extrabold' : 'font-medium'
                          }`}
                          style={{ color: isActive ? textPrimary : textSecondary }}
                        >
                          {cat.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Filter Pills */}
              <div className="flex items-center gap-2 overflow-x-auto scrollbar-none">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E8E8E8] bg-white text-[11px] font-bold text-[#1C1C1C] shrink-0">
                  <SlidersHorizontal className="w-3 h-3" /> Filters
                </span>
                {showNearAndFast && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E8E8E8] bg-white text-[11px] font-bold text-[#1C1C1C] shrink-0">
                    <Zap className="w-3 h-3" style={{ color: secondaryColor }} /> Near &amp; Fast
                  </span>
                )}
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E8E8E8] bg-white text-[11px] font-bold text-[#1C1C1C] shrink-0">
                  Open Now
                </span>
                {showMapView && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E8E8E8] bg-white text-[11px] font-bold text-[#1C1C1C] shrink-0">
                    <MapIcon className="w-3 h-3" /> Map View
                  </span>
                )}
              </div>
            </div>

            {/* CMS Banners */}
            {showBanners && activeBanners.length > 0 && (
              <div className="px-4 pt-3 flex gap-3 overflow-x-auto scrollbar-none">
                {activeBanners.map((b) => (
                  <div
                    key={b.id}
                    className="w-72 h-36 rounded-2xl shrink-0 overflow-hidden relative bg-gradient-to-br from-[#E23744] to-[#C12734] p-4 flex flex-col justify-end text-white"
                  >
                    {(b.mobileImageUrl || b.imageUrl) && (
                      <img
                        src={b.mobileImageUrl || b.imageUrl}
                        alt={b.title}
                        className="absolute inset-0 w-full h-full object-cover opacity-65"
                      />
                    )}
                    <div className="relative z-10">
                      <p className="text-sm font-extrabold truncate">{b.title}</p>
                      {b.subtitle && (
                        <p className="text-[11px] text-white/85 truncate">
                          {b.subtitle}
                        </p>
                      )}
                      {b.buttonText && (
                        <span className="inline-block mt-1.5 px-2.5 py-0.5 rounded-full bg-black/70 text-[10px] font-bold">
                          {b.buttonText} &gt;
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* CMS Promotions Strip */}
            {showPromotions && promotions.length > 0 && (
              <div className="px-4 pt-3 flex gap-2 overflow-x-auto scrollbar-none">
                {promotions.map((p) => (
                  <div
                    key={p.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 text-[11px] font-bold shrink-0"
                  >
                    <Tag className="w-3 h-3 text-blue-600" />
                    <span>
                      {p.title}
                      {p.code ? ` • ${p.code}` : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* CMS Featured Restaurants */}
            {showFeatured && featuredRestaurants.length > 0 && (
              <div className="px-4 pt-4 space-y-2">
                <p className="text-[11px] font-bold tracking-widest text-[#696969] uppercase">
                  Featured on Yoters
                </p>
                <div className="flex gap-2.5 overflow-x-auto scrollbar-none">
                  {featuredRestaurants.map((fr) => {
                    const rest = fr.restaurant;
                    if (!rest) return null;
                    return (
                      <div
                        key={fr.id}
                        className="w-48 shrink-0 bg-white rounded-xl border border-[#E8E8E8] p-2.5"
                      >
                        <span className="inline-block px-1.5 py-0.5 rounded bg-[#FCECEE] text-[#E23744] text-[9px] font-extrabold uppercase">
                          {fr.collectionName || (fr.isTrending ? 'Trending' : 'Featured')}
                        </span>
                        <p className="text-xs font-extrabold text-[#1C1C1C] mt-1 truncate">
                          {rest.name}
                        </p>
                        <p className="text-[10px] text-[#696969] truncate">
                          {rest.city}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Restaurants List (Zomato Hero Cards from Real DB) */}
            <div className="px-4 pt-4 space-y-3">
              <p className="text-[11px] font-bold tracking-widest text-[#696969] uppercase">
                {filteredRestaurants.length} Restaurants Delivering To You
              </p>

              {filteredRestaurants.map((r) => {
                const heroImg = r.featuredItem?.imageUrl || r.bannerUrl;
                return (
                  <div
                    key={r.id}
                    className="bg-white rounded-[20px] overflow-hidden shadow-sm border border-slate-100"
                  >
                    <div className="relative h-44 bg-rose-50 flex items-center justify-center">
                      {heroImg ? (
                        <img
                          src={heroImg}
                          alt={r.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <UtensilsCrossed className="w-10 h-10 text-[#E23744]" />
                      )}
                      {r.featuredItem && (
                        <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-black/65 text-white text-[11px] font-bold max-w-[75%] truncate">
                          {r.featuredItem.name} · ₹
                          {Math.round((r.featuredItem.basePricePaise || 0) / 100)}
                        </div>
                      )}
                      <div className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/35 flex items-center justify-center text-white">
                        <Bookmark className="w-3.5 h-3.5" />
                      </div>
                    </div>

                    <div className="p-3.5 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-base font-extrabold text-[#1C1C1C] truncate">
                          {r.name}
                        </h4>
                        <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-[#24963F] text-white text-[11px] font-extrabold shrink-0">
                          {r.rating != null ? (
                            <>
                              <Star className="w-3 h-3 fill-current" />
                              {Number(r.rating).toFixed(1)}
                            </>
                          ) : (
                            'NEW'
                          )}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#24963F]">
                        <Zap className="w-3.5 h-3.5 fill-current" />
                        <span>
                          {r.avgPrepMinutes ? `${r.avgPrepMinutes} mins` : 'Open now'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#696969] truncate">
                        {[...(r.cuisines || []), r.addressLine1 || r.city]
                          .filter(Boolean)
                          .join(' • ')}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Floating Pill Bottom Navigation (matches Flutter DiscoveryScreen) */}
          <div className="absolute bottom-3 left-3 right-3 h-12 bg-white rounded-full shadow-lg border border-slate-100 px-1.5 flex items-center justify-between">
            <div
              style={{ backgroundColor: navActiveBg }}
              className="flex-1 flex items-center justify-center gap-1 text-white py-1.5 rounded-full text-[11px] font-bold"
            >
              <Home className="w-3.5 h-3.5" style={{ color: primaryColor }} />
              <span>Home</span>
            </div>
            <div className="flex-1 flex items-center justify-center gap-1 text-[#696969] text-[11px] font-semibold">
              <ReceiptText className="w-3.5 h-3.5" />
              <span>Orders</span>
            </div>
            <div className="flex-1 flex items-center justify-center gap-1 text-[#696969] text-[11px] font-semibold">
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Cart</span>
            </div>
            <div className="flex-1 flex items-center justify-center gap-1 text-[#696969] text-[11px] font-semibold">
              <User className="w-3.5 h-3.5" />
              <span>Account</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
