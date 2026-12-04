'use client';

import React from 'react';
import {
  ChefHat,
  UtensilsCrossed,
  FolderKanban,
  QrCode,
  Landmark,
  LogOut,
  Store,
} from 'lucide-react';

export type RestaurantTab = 'KDS' | 'ITEMS' | 'CATEGORIES' | 'TABLES' | 'FINANCE';

interface SidebarProps {
  activeTab: RestaurantTab;
  onSelectTab: (tab: RestaurantTab) => void;
  restaurants: Array<{ id: string; name: string; city?: string }>;
  selectedRestaurantId: string;
  onChangeRestaurant: (id: string) => void;
  pendingOrdersCount: number;
  ownerName: string;
  onLogout: () => void;
}

export function Sidebar({
  activeTab,
  onSelectTab,
  restaurants,
  selectedRestaurantId,
  onChangeRestaurant,
  pendingOrdersCount,
  ownerName,
  onLogout,
}: SidebarProps) {
  const navItems: Array<{ id: RestaurantTab; label: string; icon: any; badge?: number }> = [
    { id: 'KDS', label: 'Live Kitchen (KDS)', icon: ChefHat, badge: pendingOrdersCount },
    { id: 'ITEMS', label: 'Menu Items', icon: UtensilsCrossed },
    { id: 'CATEGORIES', label: 'Categories', icon: FolderKanban },
    { id: 'TABLES', label: 'Tables & QR', icon: QrCode },
    { id: 'FINANCE', label: 'Payouts & Ledger', icon: Landmark },
  ];

  return (
    <aside className="w-60 bg-[#111622] text-slate-300 flex flex-col shrink-0 min-h-screen sticky top-0 z-20 border-r border-slate-800/60 select-none">
      {/* Brand */}
      <div className="p-4 border-b border-slate-800/60">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#ff334b] flex items-center justify-center text-white font-bold text-sm">
            Y
          </div>
          <div>
            <p className="text-sm font-bold text-white tracking-tight leading-none">YOTERS</p>
            <p className="text-[10px] text-slate-400 mt-0.5">Restaurant Partner</p>
          </div>
        </div>

        {/* Restaurant Selector */}
        {restaurants.length > 0 && (
          <div className="mt-3">
            <label className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold flex items-center gap-1 mb-1">
              <Store className="w-3 h-3" /> Active Outlet
            </label>
            <select
              value={selectedRestaurantId}
              onChange={(e) => onChangeRestaurant(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700/80 text-white text-xs rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-[#ff334b]"
            >
              {restaurants.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#ff334b] text-white shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              {item.badge !== undefined && item.badge > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                    isActive ? 'bg-white text-[#ff334b]' : 'bg-[#ff334b] text-white'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Profile */}
      <div className="p-3 border-t border-slate-800/60">
        <div className="flex items-center justify-between p-2 rounded-xl bg-slate-900/70">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="w-7 h-7 rounded-full bg-slate-700 flex items-center justify-center text-white text-xs font-bold shrink-0">
              {ownerName.charAt(0).toUpperCase()}
            </div>
            <div className="overflow-hidden">
              <p className="text-xs font-semibold text-white truncate">{ownerName}</p>
              <p className="text-[10px] text-slate-400">Partner</p>
            </div>
          </div>
          <button
            onClick={onLogout}
            title="Logout"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
}
