'use client';

import React, { useState } from 'react';
import {
  OwnerOverviewResponse,
  OwnerOutletSummary,
  RestaurantApiClient,
} from '@/lib/api';
import {
  Store,
  Plus,
  Trash2,
  UserPlus,
  Power,
  TrendingUp,
  ShoppingBag,
  Clock,
  ChefHat,
  ArrowRight,
  MapPin,
  Phone,
  X,
  CheckCircle2,
  Loader2,
  Users,
} from 'lucide-react';

const PRESET_LABELS = [
  { name: 'Bar', color: 'bg-purple-100 text-purple-700 border-purple-200' },
  { name: 'Resto', color: 'bg-rose-100 text-rose-700 border-rose-200' },
  { name: 'Chinese', color: 'bg-amber-100 text-amber-800 border-amber-200' },
  { name: 'Cloud Kitchen', color: 'bg-sky-100 text-sky-700 border-sky-200' },
  { name: 'Cafe', color: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
  { name: 'Pure Veg', color: 'bg-green-100 text-green-700 border-green-200' },
  { name: 'Biryani', color: 'bg-orange-100 text-orange-700 border-orange-200' },
  { name: 'Fast Food', color: 'bg-indigo-100 text-indigo-700 border-indigo-200' },
];

function getLabelStyle(label: string) {
  const found = PRESET_LABELS.find((p) => p.name.toLowerCase() === label.toLowerCase());
  return found ? found.color : 'bg-slate-100 text-slate-700 border-slate-200';
}

interface AllOutletsOverviewViewProps {
  overview: OwnerOverviewResponse | null;
  loading: boolean;
  token: string;
  onRefresh: () => Promise<void> | void;
  onSelectOutlet: (restaurantId: string, tab?: 'KDS' | 'ITEMS' | 'SETTINGS') => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function AllOutletsOverviewView({
  overview,
  loading,
  token,
  onRefresh,
  onSelectOutlet,
  onNotify,
}: AllOutletsOverviewViewProps) {
  const [showAddModal, setShowAddModal] = useState(false);
  const [assignTarget, setAssignTarget] = useState<OwnerOutletSummary | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Add Outlet Form State
  const [name, setName] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('Bengaluru');
  const [postalCode, setPostalCode] = useState('560001');
  const [phone, setPhone] = useState('');
  const [labels, setLabels] = useState<string[]>(['Resto']);
  const [isDeliveryEnabled, setIsDeliveryEnabled] = useState(true);
  const [isDineInEnabled, setIsDineInEnabled] = useState(true);
  const [isTakeawayEnabled, setIsTakeawayEnabled] = useState(true);
  const [includeManager, setIncludeManager] = useState(true);
  const [managerFirstName, setManagerFirstName] = useState('');
  const [managerLastName, setManagerLastName] = useState('');
  const [managerEmail, setManagerEmail] = useState('');
  const [managerPhone, setManagerPhone] = useState('');
  const [managerPassword, setManagerPassword] = useState('');
  const [creating, setCreating] = useState(false);

  // Assign Manager Modal State
  const [assignFirstName, setAssignFirstName] = useState('');
  const [assignLastName, setAssignLastName] = useState('');
  const [assignEmail, setAssignEmail] = useState('');
  const [assignPhone, setAssignPhone] = useState('');
  const [assignPassword, setAssignPassword] = useState('');
  const [assignRole, setAssignRole] = useState<'MANAGER' | 'KITCHEN_STAFF'>('MANAGER');
  const [assigning, setAssigning] = useState(false);

  const toggleNewLabel = (label: string) => {
    setLabels((prev) =>
      prev.includes(label) ? prev.filter((l) => l !== label) : [...prev, label],
    );
  };

  const handleCreateOutlet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !addressLine1.trim()) {
      onNotify('Outlet name and street address are required', true);
      return;
    }
    if (includeManager && managerEmail.trim() && managerPassword && managerPassword.length < 6) {
      onNotify('Manager password must be at least 6 characters', true);
      return;
    }
    setCreating(true);
    try {
      await RestaurantApiClient.createOwnerOutlet(
        {
          name: name.trim(),
          addressLine1: addressLine1.trim(),
          city: city.trim() || 'Bengaluru',
          postalCode: postalCode.trim() || '560001',
          phone: phone.trim() || undefined,
          labels,
          isDeliveryEnabled,
          isDineInEnabled,
          isTakeawayEnabled,
          isAcceptingOrders: true,
          ...(includeManager && managerEmail.trim()
            ? {
                managerEmail: managerEmail.trim(),
                managerFirstName: managerFirstName.trim() || undefined,
                managerLastName: managerLastName.trim() || undefined,
                managerPhone: managerPhone.trim() || undefined,
                managerPassword: managerPassword || undefined,
              }
            : {}),
        },
        token,
      );
      onNotify(`Outlet "${name.trim()}" created successfully!`);
      setShowAddModal(false);
      setName('');
      setAddressLine1('');
      setPhone('');
      setManagerFirstName('');
      setManagerLastName('');
      setManagerEmail('');
      setManagerPhone('');
      setManagerPassword('');
      await onRefresh();
    } catch (err: any) {
      onNotify(err.message || 'Failed to create outlet', true);
    } finally {
      setCreating(false);
    }
  };

  const handleToggleOpen = async (outlet: OwnerOutletSummary) => {
    setBusyId(outlet.id);
    try {
      const next = !outlet.isAcceptingOrders;
      await RestaurantApiClient.updateOutletSettings(
        outlet.id,
        { isAcceptingOrders: next },
        token,
      );
      onNotify(`${outlet.name} is now ${next ? 'OPEN' : 'CLOSED'}`);
      await onRefresh();
    } catch (err: any) {
      onNotify(err.message || 'Failed to toggle outlet status', true);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteOutlet = async (outlet: OwnerOutletSummary) => {
    if (!overview || overview.outlets.length <= 1) {
      onNotify('You must keep at least one outlet.', true);
      return;
    }
    const confirmed = window.confirm(
      `Delete "${outlet.name}"?\n\nIf this outlet has past orders, it will be archived and removed from active dashboards while preserving financial history.`,
    );
    if (!confirmed) return;

    setBusyId(outlet.id);
    try {
      const res = await RestaurantApiClient.deleteOutlet(outlet.id, token);
      onNotify(res.message || `${outlet.name} removed`);
      await onRefresh();
    } catch (err: any) {
      onNotify(err.message || 'Failed to delete outlet', true);
    } finally {
      setBusyId(null);
    }
  };

  const handleAssignManager = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTarget || !assignEmail.trim()) return;
    setAssigning(true);
    try {
      await RestaurantApiClient.addStaff(
        assignTarget.id,
        {
          userIdentifier: assignEmail.trim(),
          role: assignRole,
          firstName: assignFirstName.trim() || undefined,
          lastName: assignLastName.trim() || undefined,
          phone: assignPhone.trim() || undefined,
          password: assignPassword || undefined,
        },
        token,
      );
      onNotify(`Assigned ${assignEmail.trim()} as ${assignRole} for ${assignTarget.name}`);
      setAssignTarget(null);
      setAssignFirstName('');
      setAssignLastName('');
      setAssignEmail('');
      setAssignPhone('');
      setAssignPassword('');
      await onRefresh();
    } catch (err: any) {
      onNotify(err.message || 'Failed to assign manager', true);
    } finally {
      setAssigning(false);
    }
  };

  if (loading && !overview) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-10 flex items-center justify-center gap-3 text-sm font-semibold text-slate-600">
        <Loader2 className="w-5 h-5 animate-spin text-[#ff334b]" />
        Loading All Outlets Overview...
      </div>
    );
  }

  const overall = overview?.overall;
  const outlets = overview?.outlets || [];
  const recentOrders = overview?.recentOrders || [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            All Outlets — Owner Command Center
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Monitor overall performance across all branches, add or remove outlets, assign outlet managers, and jump into any individual branch.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="px-4 py-2.5 rounded-xl bg-[#ff334b] hover:bg-[#e0283f] text-white text-xs font-bold flex items-center gap-2 shadow-sm cursor-pointer self-start"
        >
          <Plus className="w-4 h-4" />
          Add New Outlet
        </button>
      </div>

      {/* Overall KPI Cards */}
      {overall && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
              <span>Total Outlets</span>
              <Store className="w-4 h-4 text-[#ff334b]" />
            </div>
            <p className="text-2xl font-extrabold text-slate-900 mt-2">
              {overall.totalOutlets}
            </p>
            <p className="text-[11px] text-emerald-600 font-semibold mt-1">
              {overall.openOutlets} OPEN • {overall.totalOutlets - overall.openOutlets} CLOSED
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
              <span>Overall Revenue</span>
              <TrendingUp className="w-4 h-4 text-emerald-600" />
            </div>
            <p className="text-2xl font-extrabold text-slate-900 mt-2">
              ₹{overall.totalRevenue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
            </p>
            <p className="text-[11px] text-slate-500 font-medium mt-1">
              Today: ₹{overall.todayRevenue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
              <span>Total Orders</span>
              <ShoppingBag className="w-4 h-4 text-indigo-600" />
            </div>
            <p className="text-2xl font-extrabold text-slate-900 mt-2">
              {overall.totalOrders}
            </p>
            <p className="text-[11px] text-slate-500 font-medium mt-1">
              Today: {overall.todayOrders} • Completed: {overall.completedOrders}
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
              <span>Live Active Orders</span>
              <Clock className="w-4 h-4 text-amber-600" />
            </div>
            <p className="text-2xl font-extrabold text-slate-900 mt-2">
              {overall.activeOrders}
            </p>
            <p className="text-[11px] text-amber-700 font-semibold mt-1">
              In kitchen / out for delivery
            </p>
          </div>
        </div>
      )}

      {/* Individual Outlets Grid */}
      <div className="space-y-3">
        <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
          Individual Outlets ({outlets.length})
        </h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {outlets.map((outlet) => {
            const managers = outlet.staff.filter((s) => s.role !== 'OWNER');
            const isBusy = busyId === outlet.id;
            return (
              <div
                key={outlet.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4 shadow-sm"
              >
                <div className="space-y-3">
                  {/* Top Row */}
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-bold text-slate-900">{outlet.name}</h3>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            outlet.isAcceptingOrders
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {outlet.isAcceptingOrders ? 'OPEN' : 'CLOSED'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 flex items-center gap-1 mt-1">
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        {outlet.addressLine1}, {outlet.city}
                      </p>
                      <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                        <Phone className="w-3.5 h-3.5 shrink-0" />
                        {outlet.phone}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleOpen(outlet)}
                        title="Toggle Open / Closed"
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 border cursor-pointer ${
                          outlet.isAcceptingOrders
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                            : 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'
                        }`}
                      >
                        <Power className="w-3.5 h-3.5" />
                        {outlet.isAcceptingOrders ? 'Open' : 'Closed'}
                      </button>

                      {outlets.length > 1 && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDeleteOutlet(outlet)}
                          title="Delete Outlet"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 border border-slate-200 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Labels & Fulfilment Modes */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {outlet.labels.map((lbl) => (
                      <span
                        key={lbl}
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getLabelStyle(lbl)}`}
                      >
                        {lbl}
                      </span>
                    ))}
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-semibold">
                      {[
                        outlet.isDeliveryEnabled && 'Delivery',
                        outlet.isDineInEnabled && 'Dine-In',
                        outlet.isTakeawayEnabled && 'Takeaway',
                      ]
                        .filter(Boolean)
                        .join(' • ') || 'No modes active'}
                    </span>
                  </div>

                  {/* Per-Outlet Metrics */}
                  <div className="grid grid-cols-4 gap-2 bg-slate-50 rounded-xl p-3 border border-slate-100">
                    <div>
                      <p className="text-[10px] text-slate-500 font-semibold">Today Rev</p>
                      <p className="text-xs font-bold text-slate-900 mt-0.5">
                        ₹{outlet.todayRevenue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500 font-semibold">Total Rev</p>
                      <p className="text-xs font-bold text-slate-900 mt-0.5">
                        ₹{outlet.totalRevenue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500 font-semibold">Active / Total</p>
                      <p className="text-xs font-bold text-slate-900 mt-0.5">
                        {outlet.activeOrders} / {outlet.totalOrders}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500 font-semibold">Menu / Tables</p>
                      <p className="text-xs font-bold text-slate-900 mt-0.5">
                        {outlet.menuItemsCount} / {outlet.tablesCount}
                      </p>
                    </div>
                  </div>

                  {/* Assigned Managers */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-600 flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" /> Assigned Managers / Staff ({managers.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setAssignTarget(outlet)}
                        className="text-[11px] font-bold text-[#ff334b] hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" /> Assign Manager
                      </button>
                    </div>
                    {managers.length === 0 ? (
                      <p className="text-[11px] text-slate-400 italic">
                        No dedicated manager assigned yet — managed by Owner.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {managers.map((m) => (
                          <span
                            key={m.id}
                            className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-medium"
                          >
                            {`${m.firstName} ${m.lastName}`.trim() || m.email} ({m.role})
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Action Footer */}
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectOutlet(outlet.id, 'KDS')}
                    className="flex-1 py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ChefHat className="w-3.5 h-3.5" />
                    Open KDS
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectOutlet(outlet.id, 'ITEMS')}
                    className="py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                  >
                    Menu
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectOutlet(outlet.id, 'SETTINGS')}
                    className="py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    Settings <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Cross-Outlet Live Orders Feed */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Recent Orders Across All Outlets
            </h2>
            <p className="text-[11px] text-slate-500">
              Real-time unified order stream across every branch
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-500">
            Showing latest {recentOrders.length}
          </span>
        </div>

        {recentOrders.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No orders placed across your outlets yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold">
                <tr>
                  <th className="px-4 py-3">Outlet</th>
                  <th className="px-4 py-3">Order / Token</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Mode</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentOrders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {ord.restaurantName}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-mono font-semibold text-slate-700">
                        #{ord.orderNumber}
                      </span>
                      {ord.pickupCode && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-bold text-[10px]">
                          {ord.pickupCode}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{ord.customerName}</td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10px]">
                        {ord.fulfilmentType}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold text-[10px]">
                        {ord.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900">
                      ₹{ord.totalAmount.toFixed(0)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onSelectOutlet(ord.restaurantId, 'KDS')}
                        className="text-[#ff334b] font-bold hover:underline cursor-pointer"
                      >
                        Go to KDS
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add New Outlet Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Add New Outlet / Branch</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateOutlet} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Outlet Name *
                  </label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. MTR Indiranagar Branch"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#ff334b]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Street Address *
                  </label>
                  <input
                    required
                    value={addressLine1}
                    onChange={(e) => setAddressLine1(e.target.value)}
                    placeholder="100 Feet Road, Indiranagar"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#ff334b]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    City
                  </label>
                  <input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#ff334b]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    PIN Code
                  </label>
                  <input
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#ff334b]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Outlet Phone (optional)
                  </label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#ff334b]"
                  />
                </div>
              </div>

              {/* Fulfilment Modes */}
              <div>
                <p className="text-xs font-semibold text-slate-700 mb-2">Fulfilment Modes</p>
                <div className="flex flex-wrap gap-3 text-xs">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isDeliveryEnabled}
                      onChange={(e) => setIsDeliveryEnabled(e.target.checked)}
                    />
                    Delivery
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isDineInEnabled}
                      onChange={(e) => setIsDineInEnabled(e.target.checked)}
                    />
                    Dine-In
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isTakeawayEnabled}
                      onChange={(e) => setIsTakeawayEnabled(e.target.checked)}
                    />
                    Takeaway
                  </label>
                </div>
              </div>

              {/* Labels */}
              <div>
                <p className="text-xs font-semibold text-slate-700 mb-2">Outlet Labels</p>
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_LABELS.map((preset) => {
                    const active = labels.includes(preset.name);
                    return (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => toggleNewLabel(preset.name)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                          active
                            ? preset.color
                            : 'bg-slate-50 text-slate-500 border-slate-200'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}
                        {preset.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional Manager Assignment */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeManager}
                    onChange={(e) => setIncludeManager(e.target.checked)}
                  />
                  Assign an Outlet Manager now (optional)
                </label>

                {includeManager && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      value={managerFirstName}
                      onChange={(e) => setManagerFirstName(e.target.value)}
                      placeholder="First Name"
                      className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                    />
                    <input
                      value={managerLastName}
                      onChange={(e) => setManagerLastName(e.target.value)}
                      placeholder="Last Name"
                      className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                    />
                    <input
                      type="email"
                      value={managerEmail}
                      onChange={(e) => setManagerEmail(e.target.value)}
                      placeholder="manager@outlet.com"
                      className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                    />
                    <input
                      value={managerPhone}
                      onChange={(e) => setManagerPhone(e.target.value)}
                      placeholder="Phone (optional)"
                      className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                    />
                    <input
                      type="password"
                      value={managerPassword}
                      onChange={(e) => setManagerPassword(e.target.value)}
                      placeholder="Password (min 6 chars, for new account)"
                      className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                    />
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 rounded-xl bg-[#ff334b] hover:bg-[#e0283f] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  Create Outlet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Manager Modal */}
      {assignTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Assign Manager</h3>
                <p className="text-xs text-slate-500">{assignTarget.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setAssignTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAssignManager} className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  value={assignFirstName}
                  onChange={(e) => setAssignFirstName(e.target.value)}
                  placeholder="First Name"
                  className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
                />
                <input
                  value={assignLastName}
                  onChange={(e) => setAssignLastName(e.target.value)}
                  placeholder="Last Name"
                  className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
                />
              </div>
              <input
                type="email"
                required
                value={assignEmail}
                onChange={(e) => setAssignEmail(e.target.value)}
                placeholder="Manager Email *"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
              <input
                value={assignPhone}
                onChange={(e) => setAssignPhone(e.target.value)}
                placeholder="Phone (optional)"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
              <select
                value={assignRole}
                onChange={(e) => setAssignRole(e.target.value as 'MANAGER' | 'KITCHEN_STAFF')}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
              >
                <option value="MANAGER">Outlet Manager (Full outlet access)</option>
                <option value="KITCHEN_STAFF">Kitchen Staff (KDS only)</option>
              </select>
              <input
                type="password"
                value={assignPassword}
                onChange={(e) => setAssignPassword(e.target.value)}
                placeholder="Password (min 6 chars, if new user)"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAssignTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={assigning}
                  className="px-4 py-2 rounded-xl bg-[#ff334b] hover:bg-[#e0283f] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {assigning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
                  Assign to Outlet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
