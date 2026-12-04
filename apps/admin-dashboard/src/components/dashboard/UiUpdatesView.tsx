'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { CMSHeader } from './cms/CMSHeader';
import { CMSTabs, CmsTabId } from './cms/CMSTabs';
import {
  ThemeStudioManager,
  UiThemeTokens,
  DEFAULT_THEME_TOKENS,
} from './cms/ThemeStudioManager';
import { BannerManager } from './cms/BannerManager';
import { CategoryManager } from './cms/CategoryManager';
import { CuisineManager } from './cms/CuisineManager';
import { FeaturedRestaurantManager } from './cms/FeaturedRestaurantManager';
import { PromotionManager } from './cms/PromotionManager';
import { HomepageLayoutBuilder } from './cms/HomepageLayoutBuilder';
import { AppContentManager } from './cms/AppContentManager';
import { NotificationManager } from './cms/NotificationManager';
import { PublishManager } from './cms/PublishManager';
import { VersionHistoryManager } from './cms/VersionHistoryManager';
import { CustomerHomepagePreview } from './cms/CustomerHomepagePreview';
import { X } from 'lucide-react';
import { api } from '@/lib/api';

type MerchSubTab = 'banners' | 'featured' | 'promotions';
type CatalogSubTab = 'categories' | 'cuisines' | 'content' | 'notifications';
type PublishSubTab = 'publish' | 'versions';

export function UiUpdatesView() {
  const [activeTab, setActiveTab] = useState<CmsTabId>('theme');
  const [merchSubTab, setMerchSubTab] = useState<MerchSubTab>('banners');
  const [catalogSubTab, setCatalogSubTab] = useState<CatalogSubTab>('categories');
  const [publishSubTab, setPublishSubTab] = useState<PublishSubTab>('publish');

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);

  const [isBannerEditorOpen, setIsBannerEditorOpen] = useState(false);
  const [isCategoryEditorOpen, setIsCategoryEditorOpen] = useState(false);
  const [isCuisineEditorOpen, setIsCuisineEditorOpen] = useState(false);
  const [isPromotionEditorOpen, setIsPromotionEditorOpen] = useState(false);
  const [isNotificationEditorOpen, setIsNotificationEditorOpen] = useState(false);

  const [overviewMetrics, setOverviewMetrics] = useState({
    totalBanners: 0,
    activeBanners: 0,
    totalCategories: 0,
    totalCuisines: 0,
    activePromotions: 0,
    homepageSections: 0,
    featuredRestaurants: 0,
    lastPublishedDate: null as string | null,
    currentVersionNumber: 0,
  });

  const [themeTokens, setThemeTokens] = useState<UiThemeTokens>(DEFAULT_THEME_TOKENS);
  const [publishedTheme, setPublishedTheme] = useState<UiThemeTokens>(DEFAULT_THEME_TOKENS);
  const [hasThemeDraft, setHasThemeDraft] = useState(false);

  const [banners, setBanners] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [cuisines, setCuisines] = useState<any[]>([]);
  const [featured, setFeatured] = useState<any[]>([]);
  const [promotions, setPromotions] = useState<any[]>([]);
  const [sections, setSections] = useState<any[]>([]);
  const [appContent, setAppContent] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [versions, setVersions] = useState<any[]>([]);

  const loadCmsData = useCallback(async () => {
    try {
      setIsRefreshing(true);
      const [
        overviewRes,
        bannersRes,
        categoriesRes,
        cuisinesRes,
        featuredRes,
        promotionsRes,
        sectionsRes,
        contentRes,
        notifsRes,
        versionsRes,
        themeRes,
      ] = await Promise.all([
        api.get('/v1/cms/overview').catch(() => ({ data: { metrics: {}, sections: [] } })),
        api.get('/v1/cms/banners').catch(() => ({ data: [] })),
        api.get('/v1/cms/categories').catch(() => ({ data: [] })),
        api.get('/v1/cms/cuisines').catch(() => ({ data: [] })),
        api.get('/v1/cms/featured-restaurants').catch(() => ({ data: [] })),
        api.get('/v1/cms/promotions').catch(() => ({ data: [] })),
        api.get('/v1/cms/home-sections').catch(() => ({ data: [] })),
        api.get('/v1/cms/app-content').catch(() => ({ data: [] })),
        api.get('/v1/cms/notifications').catch(() => ({ data: [] })),
        api.get('/v1/cms/versions').catch(() => ({ data: [] })),
        api.get('/v1/cms/app-content/theme').catch(() => ({ data: null })),
      ]);

      if (overviewRes.data?.metrics) {
        setOverviewMetrics({
          totalBanners: overviewRes.data.metrics.totalBanners ?? 0,
          activeBanners: overviewRes.data.metrics.activeBanners ?? 0,
          totalCategories: overviewRes.data.metrics.totalCategories ?? 0,
          totalCuisines: overviewRes.data.metrics.totalCuisines ?? 0,
          activePromotions: overviewRes.data.metrics.activePromotions ?? 0,
          homepageSections: overviewRes.data.metrics.homepageSections ?? 0,
          featuredRestaurants: overviewRes.data.metrics.featuredRestaurants ?? 0,
          lastPublishedDate: overviewRes.data.metrics.lastPublishedDate ?? null,
          currentVersionNumber: overviewRes.data.metrics.currentVersionNumber ?? 0,
        });
      }

      if (themeRes.data?.draft) {
        setThemeTokens({ ...DEFAULT_THEME_TOKENS, ...themeRes.data.draft });
        setPublishedTheme({
          ...DEFAULT_THEME_TOKENS,
          ...(themeRes.data.published || themeRes.data.draft),
        });
        setHasThemeDraft(Boolean(themeRes.data.hasUnpublishedChanges));
      }

      setBanners(bannersRes.data || []);
      setCategories(categoriesRes.data || []);
      setCuisines(cuisinesRes.data || []);
      setFeatured(featuredRes.data || []);
      setPromotions(promotionsRes.data || []);
      setSections(sectionsRes.data || []);
      setAppContent(contentRes.data || []);
      setNotifications(notifsRes.data || []);
      setVersions(versionsRes.data || []);
    } catch (err) {
      console.error('Failed to load CMS data:', err);
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadCmsData();
  }, [loadCmsData]);

  const appContentMap: Record<string, string> = {};
  for (const item of appContent) {
    appContentMap[item.key] =
      item.draftValue !== null && item.draftValue !== undefined
        ? item.draftValue
        : item.value;
  }

  const previewData = {
    sections,
    banners,
    categories,
    cuisines,
    featuredRestaurants: featured,
    promotions,
    appContent: appContentMap,
    theme: themeTokens,
  };

  const hasDrafts = hasThemeDraft || appContent.some((c) => c.isDraft);

  const subPillClass = (active: boolean) =>
    `px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
      active
        ? 'bg-slate-900 text-white'
        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
    }`;

  return (
    <div className="space-y-5">
      <CMSHeader
        currentVersion={overviewMetrics.currentVersionNumber}
        lastPublishedDate={overviewMetrics.lastPublishedDate}
        onRefresh={loadCmsData}
        isRefreshing={isRefreshing}
        onOpenPublish={() => {
          setActiveTab('publish');
          setPublishSubTab('publish');
        }}
        onOpenPreview={() => setIsPreviewModalOpen(true)}
        hasDrafts={hasDrafts}
      />

      <CMSTabs activeTab={activeTab} onChangeTab={setActiveTab} />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left 7 Cols: Active Editor Workspace */}
        <div className="xl:col-span-7 space-y-4">
          {activeTab === 'theme' && (
            <ThemeStudioManager
              theme={themeTokens}
              publishedTheme={publishedTheme}
              onChangeTheme={setThemeTokens}
              onSaved={loadCmsData}
            />
          )}

          {activeTab === 'layout' && (
            <HomepageLayoutBuilder
              sections={sections}
              isLoading={isRefreshing}
              onRefresh={loadCmsData}
              previewData={previewData}
            />
          )}

          {activeTab === 'merchandising' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setMerchSubTab('banners')}
                  className={subPillClass(merchSubTab === 'banners')}
                >
                  Banners ({banners.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMerchSubTab('featured')}
                  className={subPillClass(merchSubTab === 'featured')}
                >
                  Featured Restaurants ({featured.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMerchSubTab('promotions')}
                  className={subPillClass(merchSubTab === 'promotions')}
                >
                  Promotions &amp; Offers ({promotions.length})
                </button>
              </div>

              {merchSubTab === 'banners' && (
                <BannerManager
                  banners={banners}
                  isLoading={isRefreshing}
                  onRefresh={loadCmsData}
                  isEditorOpen={isBannerEditorOpen}
                  setIsEditorOpen={setIsBannerEditorOpen}
                />
              )}
              {merchSubTab === 'featured' && (
                <FeaturedRestaurantManager
                  featured={featured}
                  isLoading={isRefreshing}
                  onRefresh={loadCmsData}
                />
              )}
              {merchSubTab === 'promotions' && (
                <PromotionManager
                  promotions={promotions}
                  isLoading={isRefreshing}
                  onRefresh={loadCmsData}
                  isEditorOpen={isPromotionEditorOpen}
                  setIsEditorOpen={setIsPromotionEditorOpen}
                />
              )}
            </div>
          )}

          {activeTab === 'catalog' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setCatalogSubTab('categories')}
                  className={subPillClass(catalogSubTab === 'categories')}
                >
                  Food Categories ({categories.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCatalogSubTab('cuisines')}
                  className={subPillClass(catalogSubTab === 'cuisines')}
                >
                  Cuisines ({cuisines.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCatalogSubTab('content')}
                  className={subPillClass(catalogSubTab === 'content')}
                >
                  App Text &amp; Copy ({appContent.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCatalogSubTab('notifications')}
                  className={subPillClass(catalogSubTab === 'notifications')}
                >
                  Notifications ({notifications.length})
                </button>
              </div>

              {catalogSubTab === 'categories' && (
                <CategoryManager
                  categories={categories}
                  isLoading={isRefreshing}
                  onRefresh={loadCmsData}
                  isEditorOpen={isCategoryEditorOpen}
                  setIsEditorOpen={setIsCategoryEditorOpen}
                />
              )}
              {catalogSubTab === 'cuisines' && (
                <CuisineManager
                  cuisines={cuisines}
                  isLoading={isRefreshing}
                  onRefresh={loadCmsData}
                  isEditorOpen={isCuisineEditorOpen}
                  setIsEditorOpen={setIsCuisineEditorOpen}
                />
              )}
              {catalogSubTab === 'content' && (
                <AppContentManager
                  content={appContent}
                  isLoading={isRefreshing}
                  onRefresh={loadCmsData}
                />
              )}
              {catalogSubTab === 'notifications' && (
                <NotificationManager
                  notifications={notifications}
                  isLoading={isRefreshing}
                  onRefresh={loadCmsData}
                  isEditorOpen={isNotificationEditorOpen}
                  setIsEditorOpen={setIsNotificationEditorOpen}
                />
              )}
            </div>
          )}

          {activeTab === 'publish' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setPublishSubTab('publish')}
                  className={subPillClass(publishSubTab === 'publish')}
                >
                  Preview &amp; Publish
                </button>
                <button
                  type="button"
                  onClick={() => setPublishSubTab('versions')}
                  className={subPillClass(publishSubTab === 'versions')}
                >
                  Version History ({versions.length})
                </button>
              </div>

              {publishSubTab === 'publish' && (
                <PublishManager
                  onRefreshAll={loadCmsData}
                  onNavigateToHistory={() => setPublishSubTab('versions')}
                />
              )}
              {publishSubTab === 'versions' && (
                <VersionHistoryManager
                  versions={versions}
                  isLoading={isRefreshing}
                  onRefresh={loadCmsData}
                  onNavigateToPublish={() => setPublishSubTab('publish')}
                />
              )}
            </div>
          )}
        </div>

        {/* Right 5 Cols: Persistent Sticky Live Zomato Mobile Preview */}
        <div className="xl:col-span-5 xl:sticky xl:top-6">
          <CustomerHomepagePreview
            {...previewData}
            mode="mobile"
            showControls={true}
          />
        </div>
      </div>

      {/* Fullscreen Preview Modal */}
      {isPreviewModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-sm flex flex-col p-4 sm:p-6">
          <div className="bg-white rounded-2xl shadow-2xl flex-1 flex flex-col overflow-hidden max-w-5xl w-full mx-auto">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Full-Screen Live App Preview
                </h2>
                <p className="text-[11px] text-slate-500">
                  Live preview of theme tokens, banners, featured restaurants, and copy.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsPreviewModalOpen(false)}
                className="p-2 rounded-xl text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-hidden">
              <CustomerHomepagePreview
                {...previewData}
                mode="mobile"
                showControls={true}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
