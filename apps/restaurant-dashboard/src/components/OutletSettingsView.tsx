'use client';

import React, { useState } from 'react';
import { RestaurantApiClient } from '@/lib/api';
import {
  Power,
  Truck,
  Utensils,
  ShoppingBag,
  Tag,
  UserPlus,
  Trash2,
  ShieldCheck,
  Plus,
} from 'lucide-react';

export const PRESET_LABELS: Array<{ name: string; colorClass: string }> = [
  { name: 'Resto', colorClass: 'bg-rose-100 text-rose-700 border-rose-200' },
  { name: 'Bar', colorClass: 'bg-purple-100 text-purple-700 border-purple-200' },
  { name: 'Chinese', colorClass: 'bg-amber-100 text-amber-800 border-amber-200' },
  { name: 'Cloud Kitchen', colorClass: 'bg-sky-100 text-sky-700 border-sky-200' },
  { name: 'Cafe', colorClass: 'bg-orange-100 text-orange-700 border-orange-200' },
  { name: 'Pure Veg', colorClass: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
  { name: 'Biryani House', colorClass: 'bg-red-100 text-red-700 border-red-200' },
  { name: 'Bakery', colorClass: 'bg-pink-100 text-pink-700 border-pink-200' },
  { name: 'Fast Food', colorClass: 'bg-yellow-100 text-yellow-800 border-yellow-200' },
  { name: 'Pub', colorClass: 'bg-indigo-100 text-indigo-700 border-indigo-200' },
];

export function getLabelColorClass(label: string): string {
  const found = PRESET_LABELS.find(
    (p) => p.name.toLowerCase() === label.toLowerCase(),
  );
  return found?.colorClass || 'bg-slate-100 text-slate-700 border-slate-200';
}

interface OutletSettingsViewProps {
  restaurant: any;
  token: string;
  staff: any[];
  onRefresh: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function OutletSettingsView({
  restaurant,
  token,
  staff,
  onRefresh,
  onNotify,
}: OutletSettingsViewProps) {
  const [saving, setSaving] = useState(false);
  const [deliveryFeeRupees, setDeliveryFeeRupees] = useState<string>(() =>
    ((Number(restaurant?.deliveryFeePaise || 0)) / 100).toString(),
  );
  const [customLabel, setCustomLabel] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [password, setPassword] = useState('Password123');
  const [staffRole, setStaffRole] = useState<'MANAGER' | 'KITCHEN_STAFF'>('MANAGER');
  const [creatingStaff, setCreatingStaff] = useState(false);

  if (!restaurant) return null;

  const isOwner = restaurant.role === 'OWNER';
  const labels: string[] = Array.isArray(restaurant.labels) ? restaurant.labels : [];

  const updateSetting = async (patch: Record<string, any>, msg: string) => {
    setSaving(true);
    try {
      await RestaurantApiClient.updateOutletSettings(restaurant.id, patch, token);
      onNotify(msg);
      onRefresh();
    } catch (err: any) {
      onNotify(err.message || 'Failed to update setting', true);
    } finally {
      setSaving(false);
    }
  };

  const toggleLabel = (name: string) => {
    const exists = labels.some((l) => l.toLowerCase() === name.toLowerCase());
    const next = exists
      ? labels.filter((l) => l.toLowerCase() !== name.toLowerCase())
      : [...labels, name];
    updateSetting({ labels: next }, `Updated labels for ${restaurant.name}`);
  };

  const handleAddCustomLabel = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = customLabel.trim();
    if (!clean) return;
    if (!labels.some((l) => l.toLowerCase() === clean.toLowerCase())) {
      updateSetting({ labels: [...labels, clean] }, `Added label "${clean}"`);
    }
    setCustomLabel('');
  };

  const handleCreateManager = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) return;
    setCreatingStaff(true);
    try {
      await RestaurantApiClient.addStaff(
        restaurant.id,
        {
          userIdentifier: email.trim(),
          role: staffRole,
          firstName: firstName.trim() || 'Outlet',
          lastName: lastName.trim() || 'Manager',
          phone: phone.trim() || undefined,
          password: password.trim(),
        },
        token,
      );
      onNotify(`Created ${staffRole.toLowerCase()} login for ${email.trim()}`);
      setEmail('');
      setPhone('');
      setFirstName('');
      setLastName('');
      onRefresh();
    } catch (err: any) {
      onNotify(err.message || 'Failed to add outlet manager', true);
    } finally {
      setCreatingStaff(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Outlet Controls, Modes &amp; Team</h1>
        <p className="text-xs text-slate-500">
          Manage real-time restaurant Open/Closed status, Cloud Kitchen channels, colored venue labels, and branch-scoped manager logins
        </p>
      </div>

      {/* 1. Restaurant ON/OFF + Real-Time Fulfilment Channels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div
                className={`p-2 rounded-xl ${
                  restaurant.isAcceptingOrders
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-red-100 text-red-700'
                }`}
              >
                <Power className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">Restaurant Status (ON / OFF)</h2>
                <p className="text-xs text-slate-500">
                  {restaurant.isAcceptingOrders
                    ? 'Currently OPEN and accepting customer orders live'
                    : 'Currently CLOSED — hidden/disabled for new orders'}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                updateSetting(
                  { isAcceptingOrders: !restaurant.isAcceptingOrders },
                  !restaurant.isAcceptingOrders
                    ? `${restaurant.name} is now OPEN`
                    : `${restaurant.name} is now CLOSED`,
                )
              }
              className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                restaurant.isAcceptingOrders
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
              }`}
            >
              {restaurant.isAcceptingOrders ? 'OPEN (ON)' : 'CLOSED (OFF)'}
            </button>
          </div>

          <div className="border-t border-slate-100 pt-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Real-Time Fulfilment Channels (Cloud Kitchen Mode)
            </h3>

            {[
              {
                key: 'isDeliveryEnabled',
                label: 'Delivery',
                desc: 'Customers can order home delivery',
                icon: Truck,
                enabled: restaurant.isDeliveryEnabled !== false,
              },
              {
                key: 'isDineInEnabled',
                label: 'Dine-In (Table QR)',
                desc: 'Turn OFF if operating as a Cloud Kitchen',
                icon: Utensils,
                enabled: restaurant.isDineInEnabled !== false,
              },
              {
                key: 'isTakeawayEnabled',
                label: 'Takeaway / Self-Pickup',
                desc: 'Customers can pre-order for counter pickup',
                icon: ShoppingBag,
                enabled: restaurant.isTakeawayEnabled !== false,
              },
            ].map((ch) => {
              const Icon = ch.icon;
              return (
                <div
                  key={ch.key}
                  className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50/60"
                >
                  <div className="flex items-center gap-3">
                    <Icon className="w-4 h-4 text-slate-600" />
                    <div>
                      <p className="text-xs font-bold text-slate-900">{ch.label}</p>
                      <p className="text-[11px] text-slate-500">{ch.desc}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      updateSetting(
                        { [ch.key]: !ch.enabled },
                        `${ch.label} turned ${!ch.enabled ? 'ON' : 'OFF'}`,
                      )
                    }
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                      ch.enabled
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {ch.enabled ? 'ON' : 'OFF'}
                  </button>
                </div>
              );
            })}

            <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/60">
              <div>
                <p className="text-xs font-bold text-slate-900">Outlet Delivery Fee (₹)</p>
                <p className="text-[11px] text-slate-500">
                  Charged on Delivery orders (unless overridden by Platform Admin)
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={deliveryFeeRupees}
                  onChange={(e) => setDeliveryFeeRupees(e.target.value)}
                  className="w-20 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                />
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    updateSetting(
                      {
                        deliveryFeePaise: Math.max(
                          0,
                          Math.round(Number(deliveryFeeRupees || 0) * 100),
                        ),
                      },
                      `Updated delivery fee to ₹${Number(deliveryFeeRupees || 0)}`,
                    )
                  }
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* 2. Colored Restaurant Labels */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-[#ff334b]" />
            <h2 className="text-sm font-bold text-slate-900">
              Restaurant Labels &amp; Badges
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Select colored tags shown on customer cards &amp; menus (e.g. Bar, Resto, Chinese, Cloud Kitchen).
          </p>

          <div className="flex flex-wrap gap-2">
            {PRESET_LABELS.map((item) => {
              const active = labels.some(
                (l) => l.toLowerCase() === item.name.toLowerCase(),
              );
              return (
                <button
                  key={item.name}
                  type="button"
                  disabled={saving}
                  onClick={() => toggleLabel(item.name)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                    active
                      ? `${item.colorClass} ring-2 ring-[#ff334b]/40`
                      : 'bg-white text-slate-500 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {active ? '✓ ' : '+ '}
                  {item.name}
                </button>
              );
            })}
          </div>

          <form onSubmit={handleAddCustomLabel} className="flex gap-2 pt-2">
            <input
              type="text"
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              placeholder="Add custom label (e.g. Rooftop, Microbrewery)"
              className="flex-1 text-xs px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-[#ff334b]"
            />
            <button
              type="submit"
              disabled={saving || !customLabel.trim()}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </form>

          {labels.length > 0 && (
            <div className="pt-2 border-t border-slate-100">
              <p className="text-[11px] font-semibold text-slate-500 mb-2">
                Active Labels on Customer App:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {labels.map((lbl) => (
                  <span
                    key={lbl}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${getLabelColorClass(lbl)}`}
                  >
                    {lbl}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3. Multi-Branch Outlet Manager Logins (Owner Only) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#ff334b]" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Outlet Manager &amp; Branch Access ({restaurant.name})
              </h2>
              <p className="text-xs text-slate-500">
                {isOwner
                  ? 'As Owner you see all branches in Active Outlet. Managers created here can ONLY log in to this single outlet.'
                  : `You are logged in as ${restaurant.role || 'MANAGER'} scoped strictly to this outlet.`}
              </p>
            </div>
          </div>
        </div>

        {isOwner && (
          <form
            onSubmit={handleCreateManager}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 p-4 rounded-xl bg-slate-50 border border-slate-200"
          >
            <input
              type="text"
              required
              placeholder="First Name *"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className="text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white"
            />
            <input
              type="text"
              placeholder="Last Name"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              className="text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white"
            />
            <input
              type="email"
              required
              placeholder="Manager Email *"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white"
            />
            <input
              type="text"
              required
              placeholder="Password *"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white"
            />
            <select
              value={staffRole}
              onChange={(e) => setStaffRole(e.target.value as any)}
              className="text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white"
            >
              <option value="MANAGER">Outlet Manager</option>
              <option value="KITCHEN_STAFF">Kitchen Staff</option>
            </select>
            <button
              type="submit"
              disabled={creatingStaff}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#ff334b] hover:bg-[#e0283d] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{creatingStaff ? 'Creating...' : 'Create Login'}</span>
            </button>
          </form>
        )}

        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
          {staff.length === 0 ? (
            <p className="p-4 text-xs text-slate-500">No team members listed for this outlet yet.</p>
          ) : (
            staff.map((member: any) => {
              const u = member.user || member;
              const fullName = `${u.profile?.firstName || ''} ${u.profile?.lastName || ''}`.trim() || u.email;
              return (
                <div
                  key={member.id || u.id}
                  className="px-4 py-3 flex items-center justify-between text-xs bg-white"
                >
                  <div>
                    <p className="font-bold text-slate-900">{fullName}</p>
                    <p className="text-[11px] text-slate-500">
                      {u.email || u.phone} · <span className="font-semibold text-[#ff334b]">{member.role}</span>
                    </p>
                  </div>
                  {isOwner && member.role !== 'OWNER' && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await RestaurantApiClient.removeStaff(restaurant.id, u.id, token);
                          onNotify('Removed outlet staff member');
                          onRefresh();
                        } catch (err: any) {
                          onNotify(err.message || 'Failed to remove staff', true);
                        }
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
