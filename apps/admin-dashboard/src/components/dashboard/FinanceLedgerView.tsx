'use client';

import React, { useEffect, useState } from 'react';
import {
  AdminApiClient,
  FinanceOverview,
  PaymentRecord,
  CashCollectionRecord,
  RefundRecord,
  SettlementRecord,
  ReconciliationExceptionRecord,
} from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { Loader2, RefreshCw, CheckCircle2, AlertTriangle, Landmark, KeyRound } from 'lucide-react';

type SubTab =
  | 'OVERVIEW'
  | 'PAYMENTS'
  | 'CASH'
  | 'REFUNDS'
  | 'SETTLEMENTS'
  | 'EXCEPTIONS'
  | 'PLATFORM_FEES'
  | 'RAZORPAY';

const formatRupees = (paise?: number) => `₹${((paise || 0) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

export function FinanceLedgerView() {
  const { token } = useAuth();
  const [subTab, setSubTab] = useState<SubTab>('OVERVIEW');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [overview, setOverview] = useState<FinanceOverview | null>(null);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [cash, setCash] = useState<CashCollectionRecord[]>([]);
  const [refunds, setRefunds] = useState<RefundRecord[]>([]);
  const [settlements, setSettlements] = useState<SettlementRecord[]>([]);
  const [exceptions, setExceptions] = useState<ReconciliationExceptionRecord[]>([]);

  const [refundOverride, setRefundOverride] = useState({ orderId: '', amountRupees: '', reason: '' });
  const [disburseTarget, setDisburseTarget] = useState<SettlementRecord | null>(null);
  const [payoutRef, setPayoutRef] = useState('');
  const [resolveTarget, setResolveTarget] = useState<ReconciliationExceptionRecord | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState('');

  const [rzpForm, setRzpForm] = useState({
    enabled: false,
    mode: 'TEST' as 'TEST' | 'LIVE',
    merchantName: 'YOTERS',
    keyId: '',
    clientKey: '',
    keySecret: '',
    webhookSecret: '',
    keySecretMasked: '',
    webhookSecretMasked: '',
  });
  const [savingRzp, setSavingRzp] = useState(false);

  const [feeForm, setFeeForm] = useState({
    platformFeeRupees: '0',
    gstPercent: '0',
    defaultDeliveryFeeRupees: '0',
    overrideDeliveryFee: false,
    defaultCommissionPercent: '10',
  });
  const [savingFees, setSavingFees] = useState(false);

  const loadData = async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      if (subTab === 'OVERVIEW') setOverview(await AdminApiClient.fetchFinancialOverview(token));
      else if (subTab === 'PAYMENTS') setPayments((await AdminApiClient.fetchPayments(undefined, token)).items || []);
      else if (subTab === 'CASH') setCash((await AdminApiClient.fetchCashCollections(undefined, token)).items || []);
      else if (subTab === 'REFUNDS') setRefunds((await AdminApiClient.fetchRefunds(undefined, token)).items || []);
      else if (subTab === 'SETTLEMENTS') setSettlements((await AdminApiClient.fetchSettlements(undefined, token)).items || []);
      else if (subTab === 'EXCEPTIONS') setExceptions(await AdminApiClient.fetchReconciliationExceptions(undefined, token));
      else if (subTab === 'PLATFORM_FEES') {
        const cfg = await AdminApiClient.fetchPlatformFees(token);
        setFeeForm({
          platformFeeRupees: ((cfg.platformFeePaise || 0) / 100).toString(),
          gstPercent: ((cfg.gstRateBps || 0) / 100).toString(),
          defaultDeliveryFeeRupees: ((cfg.defaultDeliveryFeePaise || 0) / 100).toString(),
          overrideDeliveryFee: Boolean(cfg.overrideDeliveryFee),
          defaultCommissionPercent: (cfg.defaultCommissionPercent ?? 10).toString(),
        });
      }
      else if (subTab === 'RAZORPAY') {
        const cfg = await AdminApiClient.fetchPaymentSettings(token);
        setRzpForm({
          enabled: Boolean(cfg.enabled),
          mode: cfg.mode === 'LIVE' ? 'LIVE' : 'TEST',
          merchantName: cfg.merchantName || 'YOTERS',
          keyId: cfg.keyId || '',
          clientKey: cfg.clientKey || '',
          keySecret: '',
          webhookSecret: '',
          keySecretMasked: cfg.keySecretMasked || '',
          webhookSecretMasked: cfg.webhookSecretMasked || '',
        });
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load finance data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [subTab, token]);

  const handleRefundOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    try {
      await AdminApiClient.overrideRefund(
        {
          orderId: refundOverride.orderId.trim(),
          amountPaise: Math.round(Number(refundOverride.amountRupees) * 100),
          reason: refundOverride.reason.trim(),
        },
        token,
      );
      setSuccess('Refund override executed successfully');
      setRefundOverride({ orderId: '', amountRupees: '', reason: '' });
      loadData();
    } catch (err: any) {
      setError(err?.message || 'Refund override failed');
    }
  };

  const handleDisburse = async () => {
    if (!token || !disburseTarget || !payoutRef.trim()) return;
    try {
      await AdminApiClient.disburseSettlement(disburseTarget.id, { payoutTransactionRef: payoutRef.trim() }, token);
      setSuccess(`Disbursed settlement ${disburseTarget.id}`);
      setDisburseTarget(null);
      setPayoutRef('');
      loadData();
    } catch (err: any) {
      setError(err?.message || 'Disbursement failed');
    }
  };

  const handleResolveException = async () => {
    if (!token || !resolveTarget || !resolutionNotes.trim()) return;
    try {
      await AdminApiClient.resolveReconciliationException(resolveTarget.id, { resolutionNotes: resolutionNotes.trim() }, token);
      setSuccess(`Resolved exception ${resolveTarget.id}`);
      setResolveTarget(null);
      setResolutionNotes('');
      loadData();
    } catch (err: any) {
      setError(err?.message || 'Resolution failed');
    }
  };

  const tabs: Array<{ id: SubTab; label: string }> = [
    { id: 'OVERVIEW', label: 'Ledger Overview' },
    { id: 'PAYMENTS', label: 'Online Payments' },
    { id: 'CASH', label: 'Cash Collections' },
    { id: 'REFUNDS', label: 'Refunds & Overrides' },
    { id: 'SETTLEMENTS', label: 'Settlements' },
    { id: 'EXCEPTIONS', label: 'Reconciliation Exceptions' },
    { id: 'PLATFORM_FEES', label: 'Platform Fees' },
    { id: 'RAZORPAY', label: 'Razorpay Keys' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Landmark className="w-5 h-5 text-[#ff334b]" />
            Finance, Ledger & Settlements
          </h2>
          <p className="text-xs text-slate-500">Double-entry ledger balances, Razorpay & cash collections, refunds, and payouts</p>
        </div>
        <button
          onClick={loadData}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setSubTab(t.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              subTab === t.id ? 'bg-[#ff334b] text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-12 text-slate-500 text-sm gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading financial records...
        </div>
      ) : (
        <>
          {subTab === 'OVERVIEW' && overview && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-xl border border-slate-200">
                  <p className="text-xs text-slate-500">Captured Online Payments ({overview.capturedOnlinePayments.count})</p>
                  <p className="text-xl font-bold text-slate-900 mt-1">{formatRupees(overview.capturedOnlinePayments.amountPaise)}</p>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200">
                  <p className="text-xs text-slate-500">Cash Collections ({overview.cashCollections.count})</p>
                  <p className="text-xl font-bold text-slate-900 mt-1">{formatRupees(overview.cashCollections.amountPaise)}</p>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200">
                  <p className="text-xs text-slate-500">Disbursed Settlements ({overview.disbursedSettlements.count})</p>
                  <p className="text-xl font-bold text-slate-900 mt-1">{formatRupees(overview.disbursedSettlements.netPayoutPaise)}</p>
                </div>
                <div className="bg-white p-4 rounded-xl border border-slate-200">
                  <p className="text-xs text-slate-500">Open Reconciliation Exceptions</p>
                  <p className="text-xl font-bold text-[#ff334b] mt-1">{overview.openReconciliationExceptionsCount}</p>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 font-semibold text-xs text-slate-700">
                  Ledger Accounts
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5">Code</th>
                        <th className="px-4 py-2.5">Account Name</th>
                        <th className="px-4 py-2.5">Type</th>
                        <th className="px-4 py-2.5 text-right">Debit</th>
                        <th className="px-4 py-2.5 text-right">Credit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {overview.ledgerAccounts.map((acc) => (
                        <tr key={acc.code}>
                          <td className="px-4 py-2.5 font-mono text-slate-700">{acc.code}</td>
                          <td className="px-4 py-2.5 font-medium text-slate-900">{acc.name}</td>
                          <td className="px-4 py-2.5 text-slate-500">{acc.type}</td>
                          <td className="px-4 py-2.5 text-right font-mono">{formatRupees(acc.debitBalancePaise)}</td>
                          <td className="px-4 py-2.5 text-right font-mono">{formatRupees(acc.creditBalancePaise)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {subTab === 'PAYMENTS' && (
            <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Payment ID</th>
                    <th className="px-4 py-2.5">Method</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Amount</th>
                    <th className="px-4 py-2.5">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-2.5 font-mono">{p.id.slice(0, 8)}…</td>
                      <td className="px-4 py-2.5">{p.paymentMethod}</td>
                      <td className="px-4 py-2.5 font-semibold">{p.status}</td>
                      <td className="px-4 py-2.5 text-right">{formatRupees(p.amountPaise)}</td>
                      <td className="px-4 py-2.5 text-slate-500">{new Date(p.createdAt).toLocaleString()}</td>
                    </tr>
                  ))}
                  {payments.length === 0 && (
                    <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">No payments found.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {subTab === 'CASH' && (
            <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Order</th>
                    <th className="px-4 py-2.5">Restaurant</th>
                    <th className="px-4 py-2.5 text-right">Collected</th>
                    <th className="px-4 py-2.5">Notes</th>
                    <th className="px-4 py-2.5">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cash.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-2.5 font-mono">{c.order?.orderNumber || c.orderId}</td>
                      <td className="px-4 py-2.5">{c.order?.restaurant?.name || '—'}</td>
                      <td className="px-4 py-2.5 text-right">{formatRupees(c.amountCollectedPaise)}</td>
                      <td className="px-4 py-2.5 text-slate-500">{c.notes || '—'}</td>
                      <td className="px-4 py-2.5 text-slate-500">{new Date(c.collectedAt).toLocaleString()}</td>
                    </tr>
                  ))}
                  {cash.length === 0 && (
                    <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">No cash collections recorded.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {subTab === 'REFUNDS' && (
            <div className="space-y-4">
              <form onSubmit={handleRefundOverride} className="bg-white p-4 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Order ID</label>
                  <input
                    required
                    value={refundOverride.orderId}
                    onChange={(e) => setRefundOverride({ ...refundOverride, orderId: e.target.value })}
                    placeholder="Order UUID"
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Amount (₹)</label>
                  <input
                    required
                    type="number"
                    min="1"
                    step="0.01"
                    value={refundOverride.amountRupees}
                    onChange={(e) => setRefundOverride({ ...refundOverride, amountRupees: e.target.value })}
                    placeholder="150.00"
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Reason</label>
                  <input
                    required
                    value={refundOverride.reason}
                    onChange={(e) => setRefundOverride({ ...refundOverride, reason: e.target.value })}
                    placeholder="Admin override reason"
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <button type="submit" className="px-4 py-1.5 rounded-lg bg-[#ff334b] text-white text-xs font-semibold hover:bg-[#e0283f]">
                  Execute Refund Override
                </button>
              </form>

              <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Refund ID</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5 text-right">Amount</th>
                      <th className="px-4 py-2.5">Reason</th>
                      <th className="px-4 py-2.5">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {refunds.map((r) => (
                      <tr key={r.id}>
                        <td className="px-4 py-2.5 font-mono">{r.id.slice(0, 8)}…</td>
                        <td className="px-4 py-2.5 font-semibold">{r.status}</td>
                        <td className="px-4 py-2.5 text-right">{formatRupees(r.amountPaise)}</td>
                        <td className="px-4 py-2.5 text-slate-600">{r.reason || '—'}</td>
                        <td className="px-4 py-2.5 text-slate-500">{new Date(r.createdAt).toLocaleString()}</td>
                      </tr>
                    ))}
                    {refunds.length === 0 && (
                      <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">No refunds found.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {subTab === 'SETTLEMENTS' && (
            <div className="space-y-4">
              {disburseTarget && (
                <div className="bg-amber-50 border border-amber-200 p-4 rounded-xl flex flex-wrap items-center gap-3">
                  <span className="text-xs font-semibold text-amber-900">
                    Disburse {formatRupees(disburseTarget.netPayoutPaise)} to {disburseTarget.restaurant?.name || disburseTarget.restaurantId}:
                  </span>
                  <input
                    value={payoutRef}
                    onChange={(e) => setPayoutRef(e.target.value)}
                    placeholder="UTR / Payout Transaction Ref"
                    className="px-3 py-1.5 text-xs border border-amber-300 rounded-lg bg-white"
                  />
                  <button onClick={handleDisburse} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold">
                    Confirm Disburse
                  </button>
                  <button onClick={() => setDisburseTarget(null)} className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs">
                    Cancel
                  </button>
                </div>
              )}

              <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Restaurant</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5 text-right">Net Payout</th>
                      <th className="px-4 py-2.5 text-right">Commission</th>
                      <th className="px-4 py-2.5">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {settlements.map((s) => (
                      <tr key={s.id}>
                        <td className="px-4 py-2.5 font-medium">{s.restaurant?.name || s.restaurantId}</td>
                        <td className="px-4 py-2.5 font-semibold">{s.status}</td>
                        <td className="px-4 py-2.5 text-right">{formatRupees(s.netPayoutPaise)}</td>
                        <td className="px-4 py-2.5 text-right">{formatRupees(s.platformCommissionPaise)}</td>
                        <td className="px-4 py-2.5">
                          {s.status === 'DRAFT' || s.status === 'APPROVED' ? (
                            <button
                              onClick={() => setDisburseTarget(s)}
                              className="px-2.5 py-1 rounded bg-slate-900 text-white text-[11px] font-medium"
                            >
                              Disburse
                            </button>
                          ) : (
                            <span className="text-slate-400">{s.payoutTransactionRef || '—'}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                    {settlements.length === 0 && (
                      <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">No settlements generated yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {subTab === 'EXCEPTIONS' && (
            <div className="space-y-4">
              {resolveTarget && (
                <div className="bg-blue-50 border border-blue-200 p-4 rounded-xl flex flex-wrap items-center gap-3">
                  <span className="text-xs font-semibold text-blue-900">Resolve {resolveTarget.id.slice(0, 8)}…:</span>
                  <input
                    value={resolutionNotes}
                    onChange={(e) => setResolutionNotes(e.target.value)}
                    placeholder="Resolution notes"
                    className="px-3 py-1.5 text-xs border border-blue-300 rounded-lg bg-white flex-1 min-w-[200px]"
                  />
                  <button onClick={handleResolveException} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold">
                    Mark Resolved
                  </button>
                  <button onClick={() => setResolveTarget(null)} className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs">
                    Cancel
                  </button>
                </div>
              )}

              <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Type</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Description</th>
                      <th className="px-4 py-2.5">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {exceptions.map((ex) => (
                      <tr key={ex.id}>
                        <td className="px-4 py-2.5 font-medium">{ex.exceptionType}</td>
                        <td className="px-4 py-2.5 font-semibold">{ex.status}</td>
                        <td className="px-4 py-2.5 text-slate-600">{ex.resolutionNotes || `Expected ${formatRupees(ex.expectedAmountPaise)} / Actual ${formatRupees(ex.actualAmountPaise)}`}</td>
                        <td className="px-4 py-2.5">
                          {ex.status !== 'RESOLVED' ? (
                            <button
                              onClick={() => setResolveTarget(ex)}
                              className="px-2.5 py-1 rounded bg-[#ff334b] text-white text-[11px] font-medium"
                            >
                              Resolve
                            </button>
                          ) : (
                            <span className="text-emerald-600 font-medium">Resolved</span>
                          )}
                        </td>
                      </tr>
                    ))}
                    {exceptions.length === 0 && (
                      <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-400">No reconciliation exceptions.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {subTab === 'PLATFORM_FEES' && (
            <div className="bg-white rounded-xl border border-slate-200 p-6 max-w-2xl space-y-5">
              <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
                <div className="p-2.5 rounded-lg bg-[#ff334b]/10 text-[#ff334b]">
                  <Landmark className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Platform Fees, Taxes &amp; Delivery Charges</h3>
                  <p className="text-xs text-slate-500">
                    Configure customer-facing platform fee, GST rate, default delivery charge, and default restaurant commission. Changes apply live to checkout &amp; bill split-ups.
                  </p>
                </div>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!token) return;
                  setSavingFees(true);
                  setError(null);
                  setSuccess(null);
                  try {
                    const updated = await AdminApiClient.updatePlatformFees(
                      {
                        platformFeePaise: Math.max(0, Math.round(Number(feeForm.platformFeeRupees || 0) * 100)),
                        gstRateBps: Math.max(0, Math.round(Number(feeForm.gstPercent || 0) * 100)),
                        defaultDeliveryFeePaise: Math.max(
                          0,
                          Math.round(Number(feeForm.defaultDeliveryFeeRupees || 0) * 100),
                        ),
                        overrideDeliveryFee: feeForm.overrideDeliveryFee,
                        defaultCommissionPercent: Math.max(0, Number(feeForm.defaultCommissionPercent || 0)),
                      },
                      token,
                    );
                    setFeeForm({
                      platformFeeRupees: ((updated.platformFeePaise || 0) / 100).toString(),
                      gstPercent: ((updated.gstRateBps || 0) / 100).toString(),
                      defaultDeliveryFeeRupees: ((updated.defaultDeliveryFeePaise || 0) / 100).toString(),
                      overrideDeliveryFee: Boolean(updated.overrideDeliveryFee),
                      defaultCommissionPercent: (updated.defaultCommissionPercent ?? 10).toString(),
                    });
                    setSuccess('Platform fee settings saved and applied live!');
                  } catch (err: any) {
                    setError(err?.message || 'Failed to save platform fee settings');
                  } finally {
                    setSavingFees(false);
                  }
                }}
                className="space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Customer Platform Fee (₹ per order)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={feeForm.platformFeeRupees}
                      onChange={(e) => setFeeForm({ ...feeForm, platformFeeRupees: e.target.value })}
                      placeholder="e.g. 5"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                    />
                    <p className="text-[11px] text-slate-400 mt-1">
                      Shown explicitly in customer bill split-up (set 0 to disable).
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      GST / Tax Rate (%)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="50"
                      step="0.1"
                      value={feeForm.gstPercent}
                      onChange={(e) => setFeeForm({ ...feeForm, gstPercent: e.target.value })}
                      placeholder="e.g. 5"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                    />
                    <p className="text-[11px] text-slate-400 mt-1">
                      Applied on item subtotal (e.g. 5 = 5% GST).
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Default Delivery Fee (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={feeForm.defaultDeliveryFeeRupees}
                      onChange={(e) =>
                        setFeeForm({
                          ...feeForm,
                          defaultDeliveryFeeRupees: e.target.value,
                          overrideDeliveryFee: true,
                        })
                      }
                      placeholder="e.g. 30"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                    />
                    <label className="mt-1.5 inline-flex items-center gap-2 text-[11px] font-medium text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={feeForm.overrideDeliveryFee}
                        onChange={(e) =>
                          setFeeForm({ ...feeForm, overrideDeliveryFee: e.target.checked })
                        }
                        className="w-3.5 h-3.5 accent-[#ff334b]"
                      />
                      Override all restaurant delivery fees with this amount
                    </label>
                    {!feeForm.overrideDeliveryFee && (
                      <p className="mt-1 text-[11px] text-amber-600">
                        Override is OFF — restaurants with custom fees (e.g. ₹30) will use their own fee instead.
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Default Restaurant Commission (%)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="50"
                      step="0.5"
                      value={feeForm.defaultCommissionPercent}
                      onChange={(e) =>
                        setFeeForm({ ...feeForm, defaultCommissionPercent: e.target.value })
                      }
                      placeholder="e.g. 10"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                    />
                    <p className="text-[11px] text-slate-400 mt-1">
                      Default settlement commission percentage.
                    </p>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={savingFees}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#ff334b] text-white text-xs font-semibold hover:bg-[#e0283d] disabled:opacity-50 cursor-pointer"
                  >
                    {savingFees && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Save Platform Fees
                  </button>
                </div>
              </form>
            </div>
          )}

          {subTab === 'RAZORPAY' && (
            <div className="bg-white rounded-xl border border-slate-200 p-6 max-w-2xl space-y-5">
              <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
                <div className="p-2.5 rounded-lg bg-[#ff334b]/10 text-[#ff334b]">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Razorpay Payment Gateway Keys</h3>
                  <p className="text-xs text-slate-500">
                    Configure Razorpay API Key ID, Client Key, Key Secret, and Webhook Secret. Public keys sync live to the Customer App.
                  </p>
                </div>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!token) return;
                  setSavingRzp(true);
                  setError(null);
                  setSuccess(null);
                  try {
                    const updated = await AdminApiClient.updatePaymentSettings(
                      {
                        enabled: rzpForm.enabled,
                        mode: rzpForm.mode,
                        merchantName: rzpForm.merchantName,
                        keyId: rzpForm.keyId,
                        clientKey: rzpForm.clientKey,
                        keySecret: rzpForm.keySecret || undefined,
                        webhookSecret: rzpForm.webhookSecret || undefined,
                      },
                      token,
                    );
                    setRzpForm((prev) => ({
                      ...prev,
                      keySecret: '',
                      webhookSecret: '',
                      keySecretMasked: updated.keySecretMasked || '',
                      webhookSecretMasked: updated.webhookSecretMasked || '',
                    }));
                    setSuccess('Razorpay payment keys saved successfully');
                  } catch (err: any) {
                    setError(err?.message || 'Failed to save Razorpay keys');
                  } finally {
                    setSavingRzp(false);
                  }
                }}
                className="space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 bg-slate-50">
                    <span className="text-xs font-semibold text-slate-700">Enable Razorpay Online Payments</span>
                    <input
                      type="checkbox"
                      checked={rzpForm.enabled}
                      onChange={(e) => setRzpForm({ ...rzpForm, enabled: e.target.checked })}
                      className="w-4 h-4 accent-[#ff334b]"
                    />
                  </label>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Environment Mode</label>
                    <select
                      value={rzpForm.mode}
                      onChange={(e) => setRzpForm({ ...rzpForm, mode: e.target.value as 'TEST' | 'LIVE' })}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="TEST">TEST (Sandbox)</option>
                      <option value="LIVE">LIVE (Production)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Merchant Display Name</label>
                  <input
                    type="text"
                    value={rzpForm.merchantName}
                    onChange={(e) => setRzpForm({ ...rzpForm, merchantName: e.target.value })}
                    placeholder="YOTERS"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Razorpay API Key ID</label>
                    <input
                      type="text"
                      value={rzpForm.keyId}
                      onChange={(e) => setRzpForm({ ...rzpForm, keyId: e.target.value })}
                      placeholder="rzp_test_xxxxxxxxxxxx"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Client Key</label>
                    <input
                      type="text"
                      value={rzpForm.clientKey}
                      onChange={(e) => setRzpForm({ ...rzpForm, clientKey: e.target.value })}
                      placeholder="Optional client key"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Key Secret {rzpForm.keySecretMasked && <span className="text-emerald-600">({rzpForm.keySecretMasked})</span>}
                    </label>
                    <input
                      type="password"
                      value={rzpForm.keySecret}
                      onChange={(e) => setRzpForm({ ...rzpForm, keySecret: e.target.value })}
                      placeholder={rzpForm.keySecretMasked ? 'Leave blank to keep existing' : 'Enter Razorpay Key Secret'}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Webhook Secret {rzpForm.webhookSecretMasked && <span className="text-emerald-600">({rzpForm.webhookSecretMasked})</span>}
                    </label>
                    <input
                      type="password"
                      value={rzpForm.webhookSecret}
                      onChange={(e) => setRzpForm({ ...rzpForm, webhookSecret: e.target.value })}
                      placeholder={rzpForm.webhookSecretMasked ? 'Leave blank to keep existing' : 'Enter Webhook Secret'}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
                    />
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={savingRzp}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#ff334b] text-white text-xs font-semibold hover:bg-[#e0283d] disabled:opacity-50"
                  >
                    {savingRzp && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Save Razorpay Settings
                  </button>
                </div>
              </form>
            </div>
          )}
        </>
      )}
    </div>
  );
}
