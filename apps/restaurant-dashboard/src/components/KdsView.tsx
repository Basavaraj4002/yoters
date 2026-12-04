'use client';

import React, { useState } from 'react';
import {
  KitchenOrder,
  OrderStatus,
  FulfilmentType,
  OrderApiClient,
} from '@/lib/api';
import {
  ChefHat,
  Clock,
  CheckCircle2,
  XCircle,
  Truck,
  Utensils,
  ShoppingBag,
  RefreshCw,
} from 'lucide-react';

interface KdsViewProps {
  restaurantId: string;
  token: string;
  orders: KitchenOrder[];
  loading: boolean;
  onRefresh: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

const STATUS_BADGE: Record<string, string> = {
  PLACED: 'bg-amber-100 text-amber-800 border-amber-200',
  ACCEPTED: 'bg-blue-100 text-blue-800 border-blue-200',
  PREPARING: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  READY_FOR_PICKUP: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  OUT_FOR_DELIVERY: 'bg-purple-100 text-purple-800 border-purple-200',
  SERVED: 'bg-slate-100 text-slate-700 border-slate-200',
  FULFILLED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  REJECTED: 'bg-red-100 text-red-700 border-red-200',
  CANCELLED_BY_CUSTOMER: 'bg-red-50 text-red-600 border-red-200',
};

export function KdsView({
  restaurantId,
  token,
  orders,
  loading,
  onRefresh,
  onNotify,
}: KdsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | OrderStatus>('ALL');
  const [fulfilmentFilter, setFulfilmentFilter] = useState<'ALL' | FulfilmentType>('ALL');
  const [actionId, setActionId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<KitchenOrder | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [riderTarget, setRiderTarget] = useState<KitchenOrder | null>(null);
  const [riderName, setRiderName] = useState('');
  const [riderPhone, setRiderPhone] = useState('');

  const filtered = orders.filter((o) => {
    if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
    if (fulfilmentFilter !== 'ALL' && o.fulfilmentType !== fulfilmentFilter) return false;
    return true;
  });

  const placedCount = orders.filter((o) => o.status === 'PLACED').length;
  const prepCount = orders.filter((o) => o.status === 'ACCEPTED' || o.status === 'PREPARING').length;
  const readyCount = orders.filter((o) => o.status === 'READY_FOR_PICKUP' || o.status === 'OUT_FOR_DELIVERY').length;

  const runAction = async (orderId: string, fn: () => Promise<any>, successMsg: string) => {
    setActionId(orderId);
    try {
      await fn();
      onNotify(successMsg);
      onRefresh();
    } catch (err: any) {
      onNotify(err.message || 'Action failed', true);
    } finally {
      setActionId(null);
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget || !rejectReason.trim()) return;
    await runAction(
      rejectTarget.id,
      () => OrderApiClient.rejectOrder(restaurantId, rejectTarget.id, rejectReason.trim(), token),
      `Order ${rejectTarget.orderNumber} rejected`,
    );
    setRejectTarget(null);
    setRejectReason('');
  };

  const handleDispatchRider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!riderTarget) return;
    await runAction(
      riderTarget.id,
      () =>
        OrderApiClient.updateStatus(
          restaurantId,
          riderTarget.id,
          'OUT_FOR_DELIVERY',
          riderName && riderPhone ? { riderName, riderPhone } : undefined,
          token,
        ),
      `Order ${riderTarget.orderNumber} dispatched for delivery`,
    );
    setRiderTarget(null);
    setRiderName('');
    setRiderPhone('');
  };

  return (
    <div className="space-y-5">
      {/* Header & KPIs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Live Kitchen Display (KDS)</h1>
          <p className="text-xs text-slate-500">Accept incoming tickets and track preparation in real time</p>
        </div>
        <button
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 font-medium">New Incoming</p>
            <p className="text-2xl font-bold text-amber-600 mt-0.5">{placedCount}</p>
          </div>
          <Clock className="w-8 h-8 text-amber-500/30" />
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 font-medium">In Preparation</p>
            <p className="text-2xl font-bold text-indigo-600 mt-0.5">{prepCount}</p>
          </div>
          <ChefHat className="w-8 h-8 text-indigo-500/30" />
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 font-medium">Ready / Out for Delivery</p>
            <p className="text-2xl font-bold text-emerald-600 mt-0.5">{readyCount}</p>
          </div>
          <CheckCircle2 className="w-8 h-8 text-emerald-500/30" />
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 rounded-xl border border-slate-200">
        <div className="flex flex-wrap gap-1.5">
          {(['ALL', 'DINE_IN', 'TAKEAWAY', 'DELIVERY'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFulfilmentFilter(f)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                fulfilmentFilter === f
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {f === 'ALL' ? 'All Channels' : f.replace('_', ' ')}
            </button>
          ))}
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as any)}
          className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 bg-white"
        >
          <option value="ALL">All Statuses</option>
          <option value="PLACED">New (Placed)</option>
          <option value="ACCEPTED">Accepted</option>
          <option value="PREPARING">Preparing</option>
          <option value="READY_FOR_PICKUP">Ready for Pickup</option>
          <option value="OUT_FOR_DELIVERY">Out for Delivery</option>
          <option value="FULFILLED">Fulfilled</option>
        </select>
      </div>

      {/* Order Cards */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
          <ChefHat className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-700">No kitchen orders match your filters</p>
          <p className="text-xs text-slate-400 mt-1">New customer orders will appear here automatically.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((order) => (
            <div
              key={order.id}
              className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col justify-between shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-sm text-slate-900">
                        #{order.orderNumber}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold">
                        {order.fulfilmentType === 'DELIVERY' ? (
                          <Truck className="w-3 h-3" />
                        ) : order.fulfilmentType === 'DINE_IN' ? (
                          <Utensils className="w-3 h-3" />
                        ) : (
                          <ShoppingBag className="w-3 h-3" />
                        )}
                        {order.fulfilmentType.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      {order.table ? `Table ${order.table.tableNumber}` : order.user?.profile?.firstName || 'Customer'} •{' '}
                      {new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      STATUS_BADGE[order.status] || 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {order.status.replace(/_/g, ' ')}
                  </span>
                </div>

                {/* Items */}
                <ul className="py-3 space-y-1.5 text-xs">
                  {order.items.map((item) => (
                    <li key={item.id} className="flex items-center justify-between text-slate-700">
                      <span>
                        <span className="font-bold text-slate-900">{item.quantity}×</span> {item.name}
                      </span>
                      <span className="font-mono text-slate-500">
                        ₹{Math.round(((item.itemPricePaise || 0) * item.quantity) / 100)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-bold text-slate-900">
                  <span>Total</span>
                  <span>₹{Math.round((order.totalAmountPaise || 0) / 100)}</span>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap gap-2">
                  {order.status === 'PLACED' && (
                    <>
                      <button
                        disabled={actionId === order.id}
                        onClick={() =>
                          runAction(
                            order.id,
                            () => OrderApiClient.acceptOrder(restaurantId, order.id, 15, token),
                            `Accepted #${order.orderNumber}`,
                          )
                        }
                        className="flex-1 py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        Accept
                      </button>
                      <button
                        disabled={actionId === order.id}
                        onClick={() => setRejectTarget(order)}
                        className="py-1.5 px-3 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </>
                  )}
                  {order.status === 'ACCEPTED' && (
                    <button
                      disabled={actionId === order.id}
                      onClick={() =>
                        runAction(
                          order.id,
                          () => OrderApiClient.updateStatus(restaurantId, order.id, 'PREPARING', undefined, token),
                          `Preparing #${order.orderNumber}`,
                        )
                      }
                      className="w-full py-1.5 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      Start Preparing
                    </button>
                  )}
                  {order.status === 'PREPARING' && (
                    <button
                      disabled={actionId === order.id}
                      onClick={() =>
                        runAction(
                          order.id,
                          () => OrderApiClient.updateStatus(restaurantId, order.id, 'READY_FOR_PICKUP', undefined, token),
                          `#${order.orderNumber} marked Ready`,
                        )
                      }
                      className="w-full py-1.5 px-3 rounded-lg bg-[#ff334b] hover:bg-[#e0283f] text-white text-xs font-semibold cursor-pointer"
                    >
                      Mark Ready
                    </button>
                  )}
                  {order.status === 'READY_FOR_PICKUP' && (
                    <>
                      {order.fulfilmentType === 'DELIVERY' ? (
                        <button
                          disabled={actionId === order.id}
                          onClick={() => setRiderTarget(order)}
                          className="w-full py-1.5 px-3 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          Dispatch Rider
                        </button>
                      ) : (
                        <button
                          disabled={actionId === order.id}
                          onClick={() =>
                            runAction(
                              order.id,
                              () =>
                                OrderApiClient.updateStatus(
                                  restaurantId,
                                  order.id,
                                  order.fulfilmentType === 'DINE_IN' ? 'SERVED' : 'FULFILLED',
                                  undefined,
                                  token,
                                ),
                              `Completed #${order.orderNumber}`,
                            )
                          }
                          className="w-full py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          {order.fulfilmentType === 'DINE_IN' ? 'Mark Served' : 'Mark Picked Up'}
                        </button>
                      )}
                    </>
                  )}
                  {order.status === 'OUT_FOR_DELIVERY' && (
                    <button
                      disabled={actionId === order.id}
                      onClick={() =>
                        runAction(
                          order.id,
                          () => OrderApiClient.updateStatus(restaurantId, order.id, 'FULFILLED', undefined, token),
                          `Delivered #${order.orderNumber}`,
                        )
                      }
                      className="w-full py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      Mark Delivered
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Reject Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleReject} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">Reject Order #{rejectTarget.orderNumber}</h3>
            <textarea
              required
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Reason for rejection (e.g., item out of stock)"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#ff334b]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold">
                Confirm Reject
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Rider Modal */}
      {riderTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleDispatchRider} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">Dispatch Rider for #{riderTarget.orderNumber}</h3>
            <input
              value={riderName}
              onChange={(e) => setRiderName(e.target.value)}
              placeholder="Rider Name (optional)"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
            />
            <input
              value={riderPhone}
              onChange={(e) => setRiderPhone(e.target.value)}
              placeholder="Rider Phone (optional)"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRiderTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-purple-600 text-white text-xs font-semibold">
                Dispatch
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
