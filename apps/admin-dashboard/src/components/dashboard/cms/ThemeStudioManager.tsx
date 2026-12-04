'use client';

import React, { useState } from 'react';
import {
  Palette,
  Type,
  Eye,
  Check,
  Loader2,
  Sparkles,
  RotateCcw,
  Trash2,
  Send,
  ListChecks,
  ImagePlus,
  Wand2,
} from 'lucide-react';
import { api } from '@/lib/api';
import { ImageUploader } from './ImageUploader';

export interface UiThemeTokens {
  primaryColor: string;
  primaryDarkColor: string;
  secondaryColor: string;
  backgroundColor: string;
  surfaceColor: string;
  textPrimaryColor: string;
  textSecondaryColor: string;
  navActiveBgColor: string;
  buttonRadius: number;
  cardRadius: number;
  addButtonText: string;
  viewCartText: string;
  placeOrderText: string;
  showVegToggle: boolean;
  showMapView: boolean;
  showNearAndFast: boolean;
  showBanners: boolean;
  showPromotions: boolean;
  showFeatured: boolean;
  showCategoryStrip: boolean;
  categoryStyle: 'circle' | 'square' | 'pill';
  categoryImageSize: number;
  categoryShowImages: boolean;
  backgroundImageUrl: string;
  backgroundImageOpacity: number;
  defaultRadiusKm: number;
}

export const DEFAULT_THEME_TOKENS: UiThemeTokens = {
  primaryColor: '#E23744',
  primaryDarkColor: '#C12734',
  secondaryColor: '#24963F',
  backgroundColor: '#F5F6F8',
  surfaceColor: '#FFFFFF',
  textPrimaryColor: '#1C1C1C',
  textSecondaryColor: '#696969',
  navActiveBgColor: '#2B2D33',
  buttonRadius: 12,
  cardRadius: 20,
  addButtonText: 'ADD +',
  viewCartText: 'View Cart',
  placeOrderText: 'Confirm & Place Order',
  showVegToggle: true,
  showMapView: true,
  showNearAndFast: true,
  showBanners: true,
  showPromotions: true,
  showFeatured: true,
  showCategoryStrip: true,
  categoryStyle: 'circle',
  categoryImageSize: 64,
  categoryShowImages: true,
  backgroundImageUrl: '',
  backgroundImageOpacity: 0.45,
  defaultRadiusKm: 15,
};

const FIELD_LABELS: Record<keyof UiThemeTokens, string> = {
  primaryColor: 'Primary Brand / Buttons',
  primaryDarkColor: 'Primary Dark / Gradients',
  secondaryColor: 'Rating & Veg Accent',
  backgroundColor: 'App Background',
  surfaceColor: 'Card Surface',
  textPrimaryColor: 'Primary Text',
  textSecondaryColor: 'Secondary Text',
  navActiveBgColor: 'Bottom Nav Active Pill',
  buttonRadius: 'Button Corner Radius',
  cardRadius: 'Card Corner Radius',
  addButtonText: 'Dish Add Button Label',
  viewCartText: 'Cart Bar CTA Label',
  placeOrderText: 'Checkout Button Label',
  showVegToggle: 'Show VEG Switch',
  showMapView: 'Show Map View Pill',
  showNearAndFast: 'Show Near & Fast Pill',
  showBanners: 'Show Hero Banners',
  showPromotions: 'Show Promotions Strip',
  showFeatured: 'Show Featured Restaurants',
  showCategoryStrip: 'Show Category Strip',
  categoryStyle: 'Category Shape Style',
  categoryImageSize: 'Category Image Size',
  categoryShowImages: 'Show Category Photos',
  backgroundImageUrl: 'App Background Image',
  backgroundImageOpacity: 'Background Image Intensity',
  defaultRadiusKm: 'Default Discovery Radius',
};

const PRESETS: Array<{ name: string; swatch: string; patch: Partial<UiThemeTokens> }> = [
  {
    name: 'Zomato Classic',
    swatch: '#E23744',
    patch: {
      primaryColor: '#E23744',
      primaryDarkColor: '#C12734',
      secondaryColor: '#24963F',
      backgroundColor: '#F5F6F8',
      surfaceColor: '#FFFFFF',
      textPrimaryColor: '#1C1C1C',
      textSecondaryColor: '#696969',
      navActiveBgColor: '#2B2D33',
    },
  },
  {
    name: 'Emerald Fresh',
    swatch: '#0A6847',
    patch: {
      primaryColor: '#0A6847',
      primaryDarkColor: '#074C34',
      secondaryColor: '#F39C12',
      backgroundColor: '#F4F7F5',
      surfaceColor: '#FFFFFF',
      textPrimaryColor: '#1E293B',
      textSecondaryColor: '#64748B',
      navActiveBgColor: '#0F2920',
    },
  },
  {
    name: 'Royal Indigo',
    swatch: '#4F46E5',
    patch: {
      primaryColor: '#4F46E5',
      primaryDarkColor: '#3730A3',
      secondaryColor: '#10B981',
      backgroundColor: '#F5F6FA',
      surfaceColor: '#FFFFFF',
      textPrimaryColor: '#111827',
      textSecondaryColor: '#6B7280',
      navActiveBgColor: '#1E1B4B',
    },
  },
  {
    name: 'Sunset Orange',
    swatch: '#EA580C',
    patch: {
      primaryColor: '#EA580C',
      primaryDarkColor: '#C2410C',
      secondaryColor: '#16A34A',
      backgroundColor: '#FAF7F5',
      surfaceColor: '#FFFFFF',
      textPrimaryColor: '#1C1917',
      textSecondaryColor: '#78716C',
      navActiveBgColor: '#292524',
    },
  },
];

interface ThemeStudioManagerProps {
  theme: UiThemeTokens;
  publishedTheme: UiThemeTokens;
  onChangeTheme: (next: UiThemeTokens) => void;
  onSaved: () => void;
}

export function ThemeStudioManager({
  theme,
  publishedTheme,
  onChangeTheme,
  onSaved,
}: ThemeStudioManagerProps) {
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [themeImageUrl, setThemeImageUrl] = useState<string>('');
  const [extractingTheme, setExtractingTheme] = useState(false);

  const rgbToHex = (r: number, g: number, b: number) =>
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();

  const mixRgb = (
    c1: [number, number, number],
    c2: [number, number, number],
    weight1: number,
  ): [number, number, number] => [
    c1[0] * weight1 + c2[0] * (1 - weight1),
    c1[1] * weight1 + c2[1] * (1 - weight1),
    c1[2] * weight1 + c2[2] * (1 - weight1),
  ];

  const extractThemeFromImage = async (
    src: string,
    allowProxyFallback = true,
    originalUrl?: string,
  ) => {
    const cleanSrc = src.trim();
    if (!cleanSrc) return;
    const targetBgUrl = originalUrl ?? cleanSrc;
    setExtractingTheme(true);
    setErrorMsg(null);
    setStatusMsg(null);

    const tryProxyFallback = async () => {
      if (!allowProxyFallback || !/^https?:\/\//i.test(cleanSrc)) {
        setExtractingTheme(false);
        setErrorMsg('Failed to load image. Check the URL or upload a local image file.');
        return;
      }
      try {
        const res = await api.post('/v1/cms/app-content/fetch-image-data-url', {
          url: cleanSrc,
        });
        const dataUrl = res?.data?.data?.dataUrl || res?.data?.dataUrl;
        if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
          await extractThemeFromImage(dataUrl, false, targetBgUrl);
          return;
        }
        throw new Error('Could not convert image URL');
      } catch (err: any) {
        setExtractingTheme(false);
        setErrorMsg(
          err?.response?.data?.message ||
            err?.message ||
            'Could not read colors from this image URL. Try uploading the image file instead.',
        );
      }
    };

    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = async () => {
      try {
        const canvas = document.createElement('canvas');
        const size = 64;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas not supported');
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        const buckets = new Map<
          string,
          { count: number; rSum: number; gSum: number; bSum: number; sat: number }
        >();

        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3];
          if (a < 128) continue;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          // Skip near-white and near-black pixels
          if (r > 240 && g > 240 && b > 240) continue;
          if (r < 20 && g < 20 && b < 20) continue;

          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const sat = max === 0 ? 0 : (max - min) / max;

          const key = `${Math.floor(r / 24)}-${Math.floor(g / 24)}-${Math.floor(b / 24)}`;
          const prev = buckets.get(key);
          if (prev) {
            prev.count += 1;
            prev.rSum += r;
            prev.gSum += g;
            prev.bSum += b;
          } else {
            buckets.set(key, { count: 1, rSum: r, gSum: g, bSum: b, sat });
          }
        }

        const ranked = Array.from(buckets.values())
          .map((b) => ({
            rgb: [b.rSum / b.count, b.gSum / b.count, b.bSum / b.count] as [
              number,
              number,
              number,
            ],
            score: b.count * (0.4 + b.sat * 2.5),
          }))
          .sort((a, b) => b.score - a.score);

        if (ranked.length === 0) {
          throw new Error('Could not detect enough distinct colors from this image.');
        }

        let primary = ranked[0].rgb;
        // Ensure white text on primary buttons stays legible (luminance <= 0.62)
        const lum = (0.299 * primary[0] + 0.587 * primary[1] + 0.114 * primary[2]) / 255;
        if (lum > 0.62) {
          primary = mixRgb(primary, [20, 20, 30], 0.72);
        }

        const primaryDark = mixRgb(primary, [0, 0, 0], 0.76);
        const secondaryCandidate = ranked.find((item) => {
          const dr = item.rgb[0] - primary[0];
          const dg = item.rgb[1] - primary[1];
          const db = item.rgb[2] - primary[2];
          return Math.sqrt(dr * dr + dg * dg + db * db) > 75;
        });
        const secondary = secondaryCandidate
          ? secondaryCandidate.rgb
          : ([36, 150, 63] as [number, number, number]);

        const bgTint = mixRgb(primary, [248, 249, 251], 0.08);
        const navDark = mixRgb(primary, [22, 24, 29], 0.22);

        applyPreset(
          {
            primaryColor: rgbToHex(primary[0], primary[1], primary[2]),
            primaryDarkColor: rgbToHex(primaryDark[0], primaryDark[1], primaryDark[2]),
            secondaryColor: rgbToHex(secondary[0], secondary[1], secondary[2]),
            backgroundColor: rgbToHex(bgTint[0], bgTint[1], bgTint[2]),
            surfaceColor: '#FFFFFF',
            textPrimaryColor: '#1C1C1C',
            textSecondaryColor: '#696969',
            navActiveBgColor: rgbToHex(navDark[0], navDark[1], navDark[2]),
            backgroundImageUrl: targetBgUrl,
            backgroundImageOpacity: theme.backgroundImageOpacity || 0.45,
          },
          'Image Theme',
        );
        setExtractingTheme(false);
      } catch (err: any) {
        if (err?.message?.includes('Tainted') || err?.name === 'SecurityError') {
          await tryProxyFallback();
          return;
        }
        setExtractingTheme(false);
        setErrorMsg(err?.message || 'Failed to extract theme colors from image.');
      }
    };
    img.onerror = () => {
      tryProxyFallback();
    };
    img.src = src;
  };

  const updateField = <K extends keyof UiThemeTokens>(key: K, val: UiThemeTokens[K]) => {
    setStatusMsg(null);
    onChangeTheme({ ...theme, [key]: val });
  };

  const applyPreset = (patch: Partial<UiThemeTokens>, presetName: string) => {
    setStatusMsg(null);
    setErrorMsg(null);
    onChangeTheme({ ...theme, ...patch });
    setStatusMsg(`Applied "${presetName}" preset to staged changes. Review summary below and click Publish.`);
  };

  const formatVal = (key: keyof UiThemeTokens, val: unknown): string => {
    if (typeof val === 'boolean') return val ? 'On' : 'Off';
    if (key === 'buttonRadius' || key === 'cardRadius' || key === 'categoryImageSize') return `${val}px`;
    if (key === 'backgroundImageOpacity') return `${Math.round(Number(val) * 100)}%`;
    if (key === 'backgroundImageUrl') return val ? 'Set' : 'None';
    if (key === 'defaultRadiusKm') return `${val} km`;
    return String(val ?? '');
  };

  const pendingChanges = (Object.keys(FIELD_LABELS) as Array<keyof UiThemeTokens>)
    .filter((key) => theme[key] !== publishedTheme[key])
    .map((key) => ({
      key,
      label: FIELD_LABELS[key],
      from: formatVal(key, publishedTheme[key]),
      to: formatVal(key, theme[key]),
    }));

  const revertSingleChange = (key: keyof UiThemeTokens) => {
    onChangeTheme({ ...theme, [key]: publishedTheme[key] });
  };

  const discardAllChanges = () => {
    setStatusMsg(null);
    onChangeTheme({ ...publishedTheme });
  };

  const handleSave = async (publishImmediately: boolean) => {
    setSaving(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      await api.put('/v1/cms/app-content/theme', {
        theme,
        publishImmediately,
      });
      setStatusMsg(
        publishImmediately
          ? 'All theme & UI changes published live to the Customer App!'
          : 'Staged changes saved as draft.',
      );
      onSaved();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Failed to save theme');
    } finally {
      setSaving(false);
    }
  };

  const colorFields: Array<{ key: keyof UiThemeTokens; label: string }> = [
    { key: 'primaryColor', label: 'Primary Brand / Buttons' },
    { key: 'primaryDarkColor', label: 'Primary Dark / Gradients' },
    { key: 'secondaryColor', label: 'Rating & Veg Accent' },
    { key: 'backgroundColor', label: 'App Background' },
    { key: 'surfaceColor', label: 'Card Surface' },
    { key: 'textPrimaryColor', label: 'Primary Text' },
    { key: 'textSecondaryColor', label: 'Secondary Text' },
    { key: 'navActiveBgColor', label: 'Bottom Nav Active Pill' },
  ];

  const toggles: Array<{ key: keyof UiThemeTokens; label: string }> = [
    { key: 'showVegToggle', label: 'Show VEG Switch next to Search' },
    { key: 'showNearAndFast', label: 'Show "Near & Fast" Filter Pill' },
    { key: 'showMapView', label: 'Show "Map View" Filter Pill' },
    { key: 'showBanners', label: 'Show Hero Banners Carousel' },
    { key: 'showPromotions', label: 'Show Promotions Strip' },
    { key: 'showFeatured', label: 'Show Featured Restaurants Row' },
    { key: 'showCategoryStrip', label: 'Show Category Circles Strip' },
    { key: 'categoryShowImages', label: 'Show Category Food Photos' },
  ];

  return (
    <div className="space-y-5">
      {statusMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
          {errorMsg}
        </div>
      )}

      {/* 1. Quick Theme Presets */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#ff334b]" />
            <h3 className="text-sm font-bold text-slate-900">1-Click Theme Presets</h3>
          </div>
          <span className="text-[11px] text-slate-400">Applies immediately to preview</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {PRESETS.map((p) => {
            const isActive =
              theme.primaryColor.toUpperCase() === p.patch.primaryColor?.toUpperCase() &&
              theme.secondaryColor.toUpperCase() === p.patch.secondaryColor?.toUpperCase();
            return (
              <button
                key={p.name}
                type="button"
                onClick={() => applyPreset(p.patch, p.name)}
                className={`flex items-center gap-2 p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                  isActive
                    ? 'border-[#ff334b] bg-rose-50/60 ring-1 ring-[#ff334b]/30'
                    : 'border-slate-200 hover:border-slate-400 bg-slate-50/60'
                }`}
              >
                <span
                  className="w-5 h-5 rounded-full shrink-0 border border-white shadow-xs"
                  style={{ backgroundColor: p.swatch }}
                />
                <span className="text-xs font-bold text-slate-800 truncate">{p.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 1b. Generate Full App Theme from Image */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ImagePlus className="w-4 h-4 text-[#ff334b]" />
            <h3 className="text-sm font-bold text-slate-900">Change Full App Theme from Image</h3>
          </div>
          <span className="text-[11px] text-slate-400">Auto-extracts brand palette</span>
        </div>
        <p className="text-xs text-slate-500">
          Upload a logo, campaign poster, or theme image (or pick a URL/preset) to automatically generate a matching full app color theme.
        </p>
        <ImageUploader
          label="Theme Source Image (Also sets Full App Background)"
          value={themeImageUrl || theme.backgroundImageUrl || ''}
          onChange={(url) => {
            setThemeImageUrl(url);
            if (!url.trim()) {
              updateField('backgroundImageUrl', '');
            } else {
              extractThemeFromImage(url);
            }
          }}
          presetCategory="banner"
        />
        {(themeImageUrl || theme.backgroundImageUrl) && (
          <div className="space-y-3 pt-1">
            <div className="space-y-1">
              <div className="flex justify-between text-xs font-medium text-slate-700">
                <span>Background Image Visibility</span>
                <span>{Math.round((theme.backgroundImageOpacity ?? 0.25) * 100)}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={75}
                value={Math.round((theme.backgroundImageOpacity ?? 0.25) * 100)}
                onChange={(e) =>
                  updateField('backgroundImageOpacity', Number(e.target.value) / 100)
                }
                className="w-full accent-[#ff334b]"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setThemeImageUrl('');
                  updateField('backgroundImageUrl', '');
                }}
                className="text-xs font-semibold text-rose-600 hover:text-rose-800 cursor-pointer"
              >
                Remove Background Image
              </button>
              <button
                type="button"
                disabled={extractingTheme}
                onClick={() =>
                  extractThemeFromImage(themeImageUrl || theme.backgroundImageUrl)
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer disabled:opacity-50"
              >
                {extractingTheme ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Wand2 className="w-3.5 h-3.5" />
                )}
                <span>Re-Extract &amp; Apply Theme</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#ff334b] text-white text-xs font-bold hover:bg-[#e0283d] cursor-pointer disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>Publish Live to App</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 2. Brand & UI Colors */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Palette className="w-4 h-4 text-[#ff334b]" />
          <h3 className="text-sm font-bold text-slate-900">App Colors</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {colorFields.map(({ key, label }) => {
            const val = String(theme[key]);
            return (
              <div
                key={key}
                className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-slate-200 bg-slate-50/50"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-800 truncate">{label}</p>
                  <p className="text-[11px] font-mono text-slate-500 uppercase">{val}</p>
                </div>
                <input
                  type="color"
                  value={val.startsWith('#') && val.length === 7 ? val : '#E23744'}
                  onChange={(e) => updateField(key, e.target.value.toUpperCase() as any)}
                  className="w-9 h-8 rounded-lg cursor-pointer border border-slate-200 bg-white p-0.5 shrink-0"
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Shapes & Button Labels */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Type className="w-4 h-4 text-[#ff334b]" />
          <h3 className="text-sm font-bold text-slate-900">Buttons, Shapes &amp; Radius</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
              <span>Button Corner Radius</span>
              <span className="font-mono text-[#ff334b]">{theme.buttonRadius}px</span>
            </label>
            <input
              type="range"
              min={6}
              max={24}
              value={theme.buttonRadius}
              onChange={(e) => updateField('buttonRadius', Number(e.target.value))}
              className="w-full accent-[#ff334b]"
            />
          </div>
          <div>
            <label className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
              <span>Card Corner Radius</span>
              <span className="font-mono text-[#ff334b]">{theme.cardRadius}px</span>
            </label>
            <input
              type="range"
              min={8}
              max={26}
              value={theme.cardRadius}
              onChange={(e) => updateField('cardRadius', Number(e.target.value))}
              className="w-full accent-[#ff334b]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Dish Add Button
            </label>
            <input
              type="text"
              value={theme.addButtonText}
              onChange={(e) => updateField('addButtonText', e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Cart Bar CTA
            </label>
            <input
              type="text"
              value={theme.viewCartText}
              onChange={(e) => updateField('viewCartText', e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Checkout Button
            </label>
            <input
              type="text"
              value={theme.placeOrderText}
              onChange={(e) => updateField('placeOrderText', e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </div>
        </div>
      </div>

      {/* 4. Category Strip Design */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">Category Strip Design</h3>
          <span className="text-[11px] text-slate-500">
            Manage items in Food Categories tab
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-slate-700">Shape Style</span>
            <div className="grid grid-cols-3 gap-2">
              {(['circle', 'square', 'pill'] as const).map((style) => (
                <button
                  key={style}
                  type="button"
                  onClick={() => updateField('categoryStyle', style)}
                  className={`py-2 px-2 rounded-xl border text-xs font-semibold capitalize cursor-pointer transition-colors ${
                    (theme.categoryStyle || 'circle') === style
                      ? 'border-[#ff334b] bg-[#ff334b]/10 text-[#ff334b]'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {style}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-xs font-medium text-slate-700">
              <span>Category Image Size</span>
              <span>{theme.categoryImageSize ?? 64}px</span>
            </div>
            <input
              type="range"
              min={48}
              max={84}
              value={theme.categoryImageSize ?? 64}
              onChange={(e) => updateField('categoryImageSize', Number(e.target.value))}
              className="w-full accent-[#ff334b]"
            />
          </div>
        </div>
      </div>

      {/* 5. Component Visibility & Discovery */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Eye className="w-4 h-4 text-[#ff334b]" />
          <h3 className="text-sm font-bold text-slate-900">Screen Components &amp; Toggles</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {toggles.map(({ key, label }) => (
            <label
              key={key}
              className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 bg-slate-50/50 cursor-pointer"
            >
              <span className="text-xs font-medium text-slate-700">{label}</span>
              <input
                type="checkbox"
                checked={Boolean(theme[key])}
                onChange={(e) => updateField(key, e.target.checked as any)}
                className="w-4 h-4 accent-[#ff334b]"
              />
            </label>
          ))}
        </div>
      </div>

      {/* 5. Staged Changes Summary & Publish Bar */}
      <div className="bg-white rounded-2xl border-2 border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ListChecks className="w-4 h-4 text-[#ff334b]" />
            <h3 className="text-sm font-bold text-slate-900">
              Changes Summary ({pendingChanges.length})
            </h3>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => applyPreset(DEFAULT_THEME_TOKENS, 'Zomato Default')}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Reset to Default
            </button>
            {pendingChanges.length > 0 && (
              <button
                type="button"
                onClick={discardAllChanges}
                className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-800 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Discard All</span>
              </button>
            )}
          </div>
        </div>

        {pendingChanges.length === 0 ? (
          <p className="text-xs text-slate-500 bg-slate-50 rounded-xl p-3 border border-slate-100">
            No pending changes. Everything matches the currently published live app.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden max-h-60 overflow-y-auto">
            {pendingChanges.map((chg) => (
              <div
                key={chg.key}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-slate-50/40 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-slate-800">{chg.label}</p>
                  <p className="text-[11px] text-slate-500 font-mono truncate">
                    {chg.from} <span className="text-slate-400">→</span>{' '}
                    <span className="text-[#ff334b] font-bold">{chg.to}</span>
                  </p>
                </div>
                <button
                  type="button"
                  title="Remove this change"
                  onClick={() => revertSingleChange(chg.key)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-600 hover:text-rose-600 hover:border-rose-200 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Remove</span>
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={saving || pendingChanges.length === 0}
            onClick={() => handleSave(false)}
            className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-40"
          >
            Save Draft
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave(true)}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#ff334b] text-white text-xs font-bold hover:bg-[#e0283d] cursor-pointer disabled:opacity-50 shadow-sm"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            <span>
              {pendingChanges.length > 0
                ? `Publish ${pendingChanges.length} Change${pendingChanges.length === 1 ? '' : 's'} Live`
                : 'Publish Live'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
