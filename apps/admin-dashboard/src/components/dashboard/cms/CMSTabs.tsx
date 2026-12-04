'use client';

import React from 'react';
import {
  Palette,
  LayoutTemplate,
  Sparkles,
  Layers,
  Send,
} from 'lucide-react';

export type CmsTabId =
  | 'theme'
  | 'layout'
  | 'merchandising'
  | 'catalog'
  | 'publish';

interface CMSTabsProps {
  activeTab: CmsTabId;
  onChangeTab: (tab: CmsTabId) => void;
  counts?: {
    banners?: number;
    categories?: number;
    cuisines?: number;
    featured?: number;
    promotions?: number;
    sections?: number;
    notifications?: number;
  };
}

export const CMS_TAB_DEFINITIONS = [
  { id: 'theme' as const, label: 'Theme & Buttons', icon: Palette },
  { id: 'layout' as const, label: 'Home Layout', icon: LayoutTemplate },
  { id: 'merchandising' as const, label: 'Banners, Featured & Offers', icon: Sparkles },
  { id: 'catalog' as const, label: 'Categories, Cuisines & Copy', icon: Layers },
  { id: 'publish' as const, label: 'Publish & History', icon: Send },
];

export function CMSTabs({ activeTab, onChangeTab }: CMSTabsProps) {
  return (
    <div className="bg-white rounded-xl border border-slate-200/80 p-1.5 shadow-xs overflow-x-auto">
      <div className="flex items-center gap-1 min-w-max">
        {CMS_TAB_DEFINITIONS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeTab(tab.id)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                isActive
                  ? 'bg-[#ff334b] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
