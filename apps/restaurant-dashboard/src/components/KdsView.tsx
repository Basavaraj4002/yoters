'use client';

import React, { useState, useEffect } from 'react';
import {
  KitchenOrder,
  OrderStatus,
  FulfilmentType,
  OrderApiClient,
  TableAlert,
  TableQrApiClient,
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
  Timer,
  Share2,
  Copy,
  Ticket,
  BellRing,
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
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [tableAlerts, setTableAlerts] = useState<TableAlert[]>([]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!restaurantId || !token) return;
    let active = true;
    const loadAlerts = async () => {
      try {
        const list = await TableQrApiClient.fetchTableAlerts(restaurantId, token);
        if (active) setTableAlerts(list);
      } catch {
        // ignore
      }
    };
    loadAlerts();
    const id = setInterval(loadAlerts, 8000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [restaurantId, token]);

  const handleAckAlert = async (alertId: string) => {
    try {
      await TableQrApiClient.acknowledgeTableAlert(restaurantId, alertId, token);
      setTableAlerts((prev) => prev.filter((a) => a.id !== alertId));
    } catch (err: any) {
      onNotify(err.message || 'Failed to acknowledge alert', true);
    }
  };

  const formatPrepTimer = (order: KitchenOrder) => {
    const startMs = new Date(order.createdAt).getTime();
    const elapsedSec = Math.max(0, Math.floor((nowMs - startMs) / 1000));
    const mins = Math.floor(elapsedSec / 60);
    const secs = elapsedSec % 60;
    const targetMin = order.estimatedReadyAt
      ? Math.max(5, Math.round((new Date(order.estimatedReadyAt).getTime() - startMs) / 60000))
      : 20;
    const isOverdue = mins >= targetMin;
    const isWarning = !isOverdue && mins >= Math.max(1, targetMin - 5);
    return {
      label: `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
      targetMin,
      isOverdue,
      isWarning,
    };
  };

  const buildDeliveryShareText = (order: KitchenOrder) => {
    const addr = order.deliveryDetail?.address;
    const customerName =
      `${order.user?.profile?.firstName || ''} ${order.user?.profile?.lastName || ''}`.trim() ||
      'Customer';
    const phone = order.deliveryDetail?.contactPhone || order.user?.phone || '';
    const addressStr = addr
      ? [addr.addressLine1, addr.landmark, addr.city, addr.pinCode].filter(Boolean).join(', ')
      : 'Address attached in order';
    const mapsUrl =
      addr?.latitude != null && addr?.longitude != null
        ? `https://maps.google.com/?q=${addr.latitude},${addr.longitude}`
        : `https://maps.google.com/?q=${encodeURIComponent(addressStr)}`;
    return [
      `YOTERS Delivery #${order.orderNumber}`,
      order.pickupCode ? `Token: ${order.pickupCode}` : null,
      `Customer: ${customerName}${phone ? ` (${phone})` : ''}`,
      `Address: ${addressStr}`,
      `Location Pin: ${mapsUrl}`,
    ]
      .filter(Boolean)
      .join('\n');
  };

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
      {tableAlerts.length > 0 && (
        <div className="space-y-2">
          {tableAlerts.map((alert) => (
            <div
              key={alert.id}
              className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 ${
                alert.alertType === 'REQUEST_BILL'
                  ? 'bg-amber-50 border-amber-300 text-amber-900'
                  : 'bg-rose-50 border-rose-300 text-rose-900'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <BellRing className="w-4 h-4 shrink-0 animate-bounce" />
                <div>
                  <p className="text-xs font-extrabold">
                    Table {alert.tableNumber} —{' '}
                    {alert.alertType === 'REQUEST_BILL'
                      ? 'Requested Bill'
                      : 'Calling Waiter'}
                  </p>
                  <p className="text-[11px] opacity-80">
                    Sent at {new Date(alert.createdAt).toLocaleTimeString()}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleAckAlert(alert.id)}
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer hover:bg-slate-800"
              >
                Acknowledge
              </button>
            </div>
          ))}
        </div>
      )}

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
                    {(order.status === 'ACCEPTED' || order.status === 'PREPARING') && (() => {
                      const t = formatPrepTimer(order);
                      return (
                        <div
                          className={`mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono font-bold ${
                            t.isOverdue
                              ? 'bg-red-100 text-red-700'
                              : t.isWarning
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-indigo-50 text-indigo-700'
                          }`}
                        >
                          <Timer className="w-3 h-3" />
                          <span>
                            {t.label} / {t.targetMin}m
                          </span>
                        </div>
                      );
                    })()}
                    {order.pickupCode &&
                      (order.status === 'READY_FOR_PICKUP' ||
                        order.status === 'SERVED' ||
                        order.status === 'OUT_FOR_DELIVERY') && (
                        <div className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-600 text-white text-[11px] font-extrabold tracking-wide">
                          <Ticket className="w-3 h-3" />
                          <span>TOKEN {order.pickupCode}</span>
                        </div>
                      )}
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
                  {order.items.map((item) => {
                    const displayName = item.itemName || item.name || 'Item';
                    const linePaise =
                      item.totalPricePaise ??
                      (item.unitPricePaise ?? item.itemPricePaise ?? 0) * item.quantity;
                    return (
                      <li key={item.id} className="flex items-center justify-between text-slate-700">
                        <span>
                          <span className="font-bold text-slate-900">{item.quantity}×</span>{' '}
                          {displayName}
                        </span>
                        <span className="font-mono text-slate-700 font-semibold">
                          ₹{Math.round(linePaise / 100)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <div className="space-y-1 text-[11px] text-slate-500">
                  {order.subtotalPaise > 0 && (
                    <div className="flex items-center justify-between">
                      <span>Items Subtotal</span>
                      <span>₹{Math.round(order.subtotalPaise / 100)}</span>
                    </div>
                  )}
                  {(order.deliveryFeePaise || 0) > 0 && (
                    <div className="flex items-center justify-between">
                      <span>Delivery Fee</span>
                      <span>₹{Math.round(order.deliveryFeePaise / 100)}</span>
                    </div>
                  )}
                  {(order.platformFeePaise || 0) > 0 && (
                    <div className="flex items-center justify-between">
                      <span>Platform Fee</span>
                      <span>₹{Math.round((order.platformFeePaise || 0) / 100)}</span>
                    </div>
                  )}
                  {(order.taxPaise || 0) > 0 && (
                    <div className="flex items-center justify-between">
                      <span>Taxes &amp; GST</span>
                      <span>₹{Math.round(order.taxPaise / 100)}</span>
                    </div>
                  )}
                  {(order.discountPaise || 0) > 0 && (
                    <div className="flex items-center justify-between text-emerald-600 font-semibold">
                      <span>Coupon Discount</span>
                      <span>-₹{Math.round((order.discountPaise || 0) / 100)}</span>
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-between text-xs font-bold text-slate-900">
                  <span>Total</span>
                  <span>₹{Math.round((order.totalAmountPaise || 0) / 100)}</span>
                </div>

                {order.fulfilmentType === 'DELIVERY' && order.deliveryDetail?.address && (
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                    <p className="text-[11px] text-slate-600 leading-snug">
                      <span className="font-bold text-slate-800">Deliver to: </span>
                      {order.deliveryDetail.address.addressLine1}, {order.deliveryDetail.address.city}
                    </p>
                    <div className="flex gap-1.5">
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(buildDeliveryShareText(order))}`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-[#25D366] hover:bg-[#1EBE5D] text-white text-[11px] font-bold transition-colors"
                      >
                        <Share2 className="w-3 h-3" />
                        <span>Share WhatsApp</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(buildDeliveryShareText(order));
                          onNotify(`Copied delivery location for #${order.orderNumber}`);
                        }}
                        className="inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-semibold cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Copy</span>
                      </button>
                    </div>
                  </div>
                )}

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
