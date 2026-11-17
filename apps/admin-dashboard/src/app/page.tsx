'use client';

import React, { useState, useEffect } from 'react';
import {
  AdminApiClient,
  AdminRestaurant,
  AdminCustomer,
  AuditLogEntry,
  RestaurantStatus,
  FinanceOverview,
  PaymentRecord,
  CashCollectionRecord,
  RefundRecord,
  SettlementRecord,
  ReconciliationExceptionRecord,
} from '../lib/api';

export default function AdminDashboardPage() {
  const [token, setToken] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'RESTAURANTS' | 'CUSTOMERS' | 'AUDIT' | 'FINANCE'>('RESTAURANTS');
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Tab 1: Restaurants State
  const [restaurants, setRestaurants] = useState<AdminRestaurant[]>([]);
  const [statusFilter, setStatusFilter] = useState<'ALL' | RestaurantStatus>('ALL');
  const [restaurantSearch, setRestaurantSearch] = useState<string>('');
  const [approvalModalRest, setApprovalModalRest] = useState<AdminRestaurant | null>(null);
  const [commissionRatePercent, setCommissionRatePercent] = useState<number>(15);
  const [approvalNotes, setApprovalNotes] = useState<string>('');
  const [suspensionModalRest, setSuspensionModalRest] = useState<AdminRestaurant | null>(null);
  const [suspensionReason, setSuspensionReason] = useState<string>('');
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // Tab 2: Customers State
  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [customerSearch, setCustomerSearch] = useState<string>('');

  // Tab 3: Audit State
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditActionFilter, setAuditActionFilter] = useState<string>('ALL');

  // Tab 4: Finance State
  const [financeSubTab, setFinanceSubTab] = useState<
    'OVERVIEW' | 'PAYMENTS' | 'CASH' | 'REFUNDS' | 'SETTLEMENTS' | 'EXCEPTIONS'
  >('OVERVIEW');
  const [financeOverview, setFinanceOverview] = useState<FinanceOverview | null>(null);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [cashCollections, setCashCollections] = useState<CashCollectionRecord[]>([]);
  const [refunds, setRefunds] = useState<RefundRecord[]>([]);
  const [settlements, setSettlements] = useState<SettlementRecord[]>([]);
  const [exceptions, setExceptions] = useState<ReconciliationExceptionRecord[]>([]);

  // Finance Modals & Forms
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [batchForm, setBatchForm] = useState({
    periodStart: new Date(Date.now() - 7 * 86400000).toISOString().split('T')[0] + 'T00:00:00.000Z',
    periodEnd: new Date().toISOString().split('T')[0] + 'T23:59:59.999Z',
    restaurantId: '',
  });
  const [disburseModalSettlement, setDisburseModalSettlement] = useState<SettlementRecord | null>(null);
  const [disburseForm, setDisburseForm] = useState({ payoutTransactionRef: '', notes: '' });
  const [resolveModalException, setResolveModalException] = useState<ReconciliationExceptionRecord | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [refundOverrideForm, setRefundOverrideForm] = useState({ orderId: '', amountRupees: '', reason: '' });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedToken = localStorage.getItem('yoters_admin_token');
      if (savedToken) setToken(savedToken);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'RESTAURANTS') {
      loadRestaurants();
    } else if (activeTab === 'CUSTOMERS') {
      loadCustomers();
    } else if (activeTab === 'AUDIT') {
      loadAuditLogs();
    } else if (activeTab === 'FINANCE') {
      if (financeSubTab === 'OVERVIEW') loadFinanceOverview();
      else if (financeSubTab === 'PAYMENTS') loadFinancePayments();
      else if (financeSubTab === 'CASH') loadCashCollections();
      else if (financeSubTab === 'REFUNDS') loadRefunds();
      else if (financeSubTab === 'SETTLEMENTS') loadSettlements();
      else if (financeSubTab === 'EXCEPTIONS') loadExceptions();
    }
  }, [token, activeTab, statusFilter, auditActionFilter, financeSubTab]);

  const loadRestaurants = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await AdminApiClient.fetchRestaurants(
        statusFilter === 'ALL' ? undefined : statusFilter,
        restaurantSearch || undefined,
        token || undefined,
      );
      setRestaurants(list);
    } catch (err: any) {
      setErrorMsg(`Failed to load restaurants: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const loadCustomers = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await AdminApiClient.fetchCustomers(customerSearch || undefined, token || undefined);
      setCustomers(list);
    } catch (err: any) {
      setErrorMsg(`Failed to load customers: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const loadAuditLogs = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const logs = await AdminApiClient.fetchAuditLogs(
        auditActionFilter === 'ALL' ? undefined : auditActionFilter,
        token || undefined,
      );
      setAuditLogs(logs);
    } catch (err: any) {
      setErrorMsg(`Failed to load audit logs: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const loadFinanceOverview = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await AdminApiClient.fetchFinancialOverview(token || undefined);
      setFinanceOverview(data);
    } catch (err: any) {
      setErrorMsg(`Failed to load financial overview: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const loadFinancePayments = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await AdminApiClient.fetchPayments(undefined, token || undefined);
      setPayments(res.items || []);
    } catch (err: any) {
      setErrorMsg(`Failed to load payments: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const loadCashCollections = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await AdminApiClient.fetchCashCollections(undefined, token || undefined);
      setCashCollections(res.items || []);
    } catch (err: any) {
      setErrorMsg(`Failed to load cash collections: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const loadRefunds = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await AdminApiClient.fetchRefunds(undefined, token || undefined);
      setRefunds(res.items || []);
    } catch (err: any) {
      setErrorMsg(`Failed to load refunds: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const loadSettlements = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await AdminApiClient.fetchSettlements(undefined, token || undefined);
      setSettlements(res.items || []);
    } catch (err: any) {
      setErrorMsg(`Failed to load settlements: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const loadExceptions = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await AdminApiClient.fetchReconciliationExceptions(undefined, token || undefined);
      setExceptions(res || []);
    } catch (err: any) {
      setErrorMsg(`Failed to load reconciliation exceptions: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateBatch = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await AdminApiClient.generateSettlementBatch(
        {
          periodStart: batchForm.periodStart,
          periodEnd: batchForm.periodEnd,
          restaurantId: batchForm.restaurantId || undefined,
        },
        token || undefined,
      );
      setShowBatchModal(false);
      setSuccessMsg(res.message || 'Settlement batch generated successfully!');
      setTimeout(() => setSuccessMsg(null), 3000);
      loadSettlements();
    } catch (err: any) {
      setErrorMsg(`Batch generation failed: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleApproveSettlement = async (settlementId: string) => {
    setActionLoadingId(settlementId);
    setErrorMsg(null);
    try {
      await AdminApiClient.approveSettlement(settlementId, token || undefined);
      setSuccessMsg('Settlement approved successfully!');
      setTimeout(() => setSuccessMsg(null), 3000);
      loadSettlements();
    } catch (err: any) {
      setErrorMsg(`Approval failed: ${err.message}`);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleDisburseSettlement = async () => {
    if (!disburseModalSettlement) return;
    setActionLoadingId(disburseModalSettlement.id);
    setErrorMsg(null);
    try {
      await AdminApiClient.disburseSettlement(
        disburseModalSettlement.id,
        disburseForm,
        token || undefined,
      );
      setDisburseModalSettlement(null);
      setDisburseForm({ payoutTransactionRef: '', notes: '' });
      setSuccessMsg('Settlement disbursed and double-entry ledger entry posted!');
      setTimeout(() => setSuccessMsg(null), 3000);
      loadSettlements();
    } catch (err: any) {
      setErrorMsg(`Disbursement failed: ${err.message}`);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleCancelSettlement = async (settlementId: string) => {
    if (!confirm('Are you sure you want to cancel this settlement? Child orders will be released.')) return;
    setActionLoadingId(settlementId);
    setErrorMsg(null);
    try {
      await AdminApiClient.cancelSettlement(settlementId, { reason: 'Cancelled by admin' }, token || undefined);
      setSuccessMsg('Settlement cancelled and child orders released.');
      setTimeout(() => setSuccessMsg(null), 3000);
      loadSettlements();
    } catch (err: any) {
      setErrorMsg(`Cancellation failed: ${err.message}`);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleOverrideRefund = async () => {
    if (!refundOverrideForm.orderId || !refundOverrideForm.amountRupees) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      await AdminApiClient.overrideRefund(
        {
          orderId: refundOverrideForm.orderId,
          amountPaise: Math.round(Number(refundOverrideForm.amountRupees) * 100),
          reason: refundOverrideForm.reason || 'Admin manual refund override',
        },
        token || undefined,
      );
      setRefundOverrideForm({ orderId: '', amountRupees: '', reason: '' });
      setSuccessMsg('Admin refund executed and recorded to ledger!');
      setTimeout(() => setSuccessMsg(null), 3000);
      loadRefunds();
    } catch (err: any) {
      setErrorMsg(`Refund override failed: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleResolveException = async () => {
    if (!resolveModalException || !resolutionNotes.trim()) return;
    setActionLoadingId(resolveModalException.id);
    setErrorMsg(null);
    try {
      await AdminApiClient.resolveReconciliationException(
        resolveModalException.id,
        { resolutionNotes },
        token || undefined,
      );
      setResolveModalException(null);
      setResolutionNotes('');
      setSuccessMsg('Reconciliation exception resolved!');
      setTimeout(() => setSuccessMsg(null), 3000);
      loadExceptions();
    } catch (err: any) {
      setErrorMsg(`Resolution failed: ${err.message}`);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleApprove = async () => {
    if (!approvalModalRest) return;
    setActionLoadingId(approvalModalRest.id);
    setErrorMsg(null);
    try {
      const updated = await AdminApiClient.approveRestaurant(
        approvalModalRest.id,
        {
          commissionRatePercent,
          notes: approvalNotes,
        },
        token || undefined,
      );
      setRestaurants((prev) => prev.map((r) => (r.id === approvalModalRest.id ? updated : r)));
      setApprovalModalRest(null);
      setApprovalNotes('');
      setSuccessMsg(`Restaurant "${updated.name}" approved and activated!`);
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err: any) {
      setErrorMsg(`Approval failed: ${err.message}`);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleSuspend = async () => {
    if (!suspensionModalRest || !suspensionReason.trim()) return;
    setActionLoadingId(suspensionModalRest.id);
    setErrorMsg(null);
    try {
      const updated = await AdminApiClient.suspendRestaurant(
        suspensionModalRest.id,
        { reason: suspensionReason.trim() },
        token || undefined,
      );
      setRestaurants((prev) => prev.map((r) => (r.id === suspensionModalRest.id ? updated : r)));
      setSuspensionModalRest(null);
      setSuspensionReason('');
      setSuccessMsg(`Restaurant "${updated.name}" suspended.`);
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err: any) {
      setErrorMsg(`Suspension failed: ${err.message}`);
    } finally {
      setActionLoadingId(null);
    }
  };

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f1f5f9', fontFamily: 'Inter, system-ui, sans-serif' }}>
      {/* Top Admin Header */}
      <header
        style={{
          backgroundColor: '#0f172a',
          color: '#ffffff',
          padding: '1rem 2rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          boxShadow: '0 2px 10px rgba(0,0,0,0.15)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div
            style={{
              backgroundColor: '#ef4444',
              color: '#ffffff',
              padding: '0.4rem 0.8rem',
              borderRadius: '6px',
              fontWeight: 800,
              fontSize: '1.1rem',
            }}
          >
            🛡️ YOTERS ADMIN
          </div>
          <div>
            <h1 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0 }}>Platform Operations & KYC Portal</h1>
            <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>Bengaluru Regional Hub</span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
          <button
            onClick={() => {
              if (activeTab === 'RESTAURANTS') loadRestaurants();
              else if (activeTab === 'CUSTOMERS') loadCustomers();
              else loadAuditLogs();
            }}
            style={{
              backgroundColor: '#1e293b',
              border: '1px solid #334155',
              color: '#cbd5e1',
              padding: '0.5rem 1rem',
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: '0.85rem',
            }}
          >
            🔄 Refresh
          </button>
          <a
            href="/login"
            style={{
              color: '#f87171',
              textDecoration: 'none',
              fontSize: '0.85rem',
              fontWeight: 600,
            }}
          >
            {token ? 'Admin Logged In' : 'Sign In as Admin'}
          </a>
        </div>
      </header>

      {/* Main Container */}
      <div style={{ maxWidth: '1440px', margin: '0 auto', padding: '1.5rem 2rem' }}>
        {/* Navigation Tabs */}
        <div style={{ display: 'flex', gap: '0.5rem', borderBottom: '2px solid #cbd5e1', marginBottom: '1.5rem' }}>
          <button
            onClick={() => setActiveTab('RESTAURANTS')}
            style={{
              padding: '0.75rem 1.5rem',
              fontWeight: 600,
              fontSize: '1rem',
              border: 'none',
              backgroundColor: 'transparent',
              borderBottom: activeTab === 'RESTAURANTS' ? '3px solid #ef4444' : '3px solid transparent',
              color: activeTab === 'RESTAURANTS' ? '#ef4444' : '#64748b',
              cursor: 'pointer',
            }}
          >
            🏪 Restaurants & KYC ({restaurants.length})
          </button>
          <button
            onClick={() => setActiveTab('CUSTOMERS')}
            style={{
              padding: '0.75rem 1.5rem',
              fontWeight: 600,
              fontSize: '1rem',
              border: 'none',
              backgroundColor: 'transparent',
              borderBottom: activeTab === 'CUSTOMERS' ? '3px solid #ef4444' : '3px solid transparent',
              color: activeTab === 'CUSTOMERS' ? '#ef4444' : '#64748b',
              cursor: 'pointer',
            }}
          >
            👥 Customers ({customers.length})
          </button>
          <button
            onClick={() => setActiveTab('AUDIT')}
            style={{
              padding: '0.75rem 1.5rem',
              fontWeight: 600,
              fontSize: '1rem',
              border: 'none',
              backgroundColor: 'transparent',
              borderBottom: activeTab === 'AUDIT' ? '3px solid #ef4444' : '3px solid transparent',
              color: activeTab === 'AUDIT' ? '#ef4444' : '#64748b',
              cursor: 'pointer',
            }}
          >
            📜 Security Audit Trail ({auditLogs.length})
          </button>
          <button
            onClick={() => setActiveTab('FINANCE')}
            style={{
              padding: '0.75rem 1.5rem',
              fontWeight: 600,
              fontSize: '1rem',
              border: 'none',
              backgroundColor: 'transparent',
              borderBottom: activeTab === 'FINANCE' ? '3px solid #ef4444' : '3px solid transparent',
              color: activeTab === 'FINANCE' ? '#ef4444' : '#64748b',
              cursor: 'pointer',
            }}
          >
            💰 Financial Controls & Ledger
          </button>
        </div>

        {/* Global Notifications */}
        {errorMsg && (
          <div
            style={{
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#991b1b',
              padding: '0.75rem 1rem',
              borderRadius: '8px',
              marginBottom: '1rem',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span>⚠️ {errorMsg}</span>
            <button
              onClick={() => {
                if (activeTab === 'RESTAURANTS') loadRestaurants();
                else if (activeTab === 'CUSTOMERS') loadCustomers();
                else loadAuditLogs();
              }}
              style={{
                backgroundColor: '#991b1b',
                color: '#fff',
                border: 'none',
                padding: '0.25rem 0.75rem',
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '0.8rem',
              }}
            >
              Retry
            </button>
          </div>
        )}

        {successMsg && (
          <div
            style={{
              backgroundColor: '#f0fdf4',
              border: '1px solid #bbf7d0',
              color: '#166534',
              padding: '0.75rem 1rem',
              borderRadius: '8px',
              marginBottom: '1rem',
            }}
          >
            ✅ {successMsg}
          </div>
        )}

        {/* TAB 1: RESTAURANTS & KYC */}
        {activeTab === 'RESTAURANTS' && (
          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '1.5rem',
                flexWrap: 'wrap',
                gap: '1rem',
              }}
            >
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.875rem', fontWeight: 600, color: '#475569' }}>Filter Status:</span>
                {(['ALL', 'PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED'] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    style={{
                      padding: '0.4rem 0.8rem',
                      borderRadius: '20px',
                      border: '1px solid',
                      borderColor: statusFilter === st ? '#ef4444' : '#cbd5e1',
                      backgroundColor: statusFilter === st ? '#ef4444' : '#ffffff',
                      color: statusFilter === st ? '#ffffff' : '#334155',
                      fontSize: '0.8125rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {st.replace(/_/g, ' ')}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <input
                  type="text"
                  placeholder="Search restaurant or city..."
                  value={restaurantSearch}
                  onChange={(e) => setRestaurantSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadRestaurants()}
                  style={{
                    padding: '0.5rem 0.75rem',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.9rem',
                    width: '240px',
                  }}
                />
                <button
                  onClick={loadRestaurants}
                  style={{
                    padding: '0.5rem 1rem',
                    borderRadius: '6px',
                    backgroundColor: '#0f172a',
                    color: '#fff',
                    border: 'none',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Search
                </button>
              </div>
            </div>

            {loading && restaurants.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '4rem', color: '#64748b' }}>
                Querying platform registry...
              </div>
            ) : restaurants.length === 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: '3rem',
                  backgroundColor: '#ffffff',
                  borderRadius: '8px',
                  border: '1px solid #e2e8f0',
                }}
              >
                No restaurants found matching filter.
              </div>
            ) : (
              <div style={{ backgroundColor: '#ffffff', borderRadius: '8px', border: '1px solid #e2e8f0', overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.875rem' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
                      <th style={{ padding: '0.85rem 1rem' }}>Restaurant</th>
                      <th style={{ padding: '0.85rem 1rem' }}>Location</th>
                      <th style={{ padding: '0.85rem 1rem' }}>Contact</th>
                      <th style={{ padding: '0.85rem 1rem' }}>Status</th>
                      <th style={{ padding: '0.85rem 1rem' }}>Commission</th>
                      <th style={{ padding: '0.85rem 1rem' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {restaurants.map((r) => {
                      const isPending = r.status === 'PENDING_VERIFICATION';
                      const isActive = r.status === 'ACTIVE';

                      return (
                        <tr key={r.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '0.85rem 1rem' }}>
                            <div style={{ fontWeight: 700, color: '#0f172a' }}>{r.name}</div>
                            <div style={{ fontSize: '0.75rem', color: '#64748b' }}>slug: {r.slug}</div>
                          </td>
                          <td style={{ padding: '0.85rem 1rem', color: '#334155' }}>
                            {r.city} ({r.pinCode})
                          </td>
                          <td style={{ padding: '0.85rem 1rem', color: '#334155' }}>
                            {r.phone}
                          </td>
                          <td style={{ padding: '0.85rem 1rem' }}>
                            <span
                              style={{
                                padding: '0.2rem 0.5rem',
                                borderRadius: '4px',
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                backgroundColor: isPending
                                  ? '#ffedd5'
                                  : isActive
                                  ? '#dcfce7'
                                  : '#fee2e2',
                                color: isPending
                                  ? '#c2410c'
                                  : isActive
                                  ? '#166534'
                                  : '#991b1b',
                              }}
                            >
                              {r.status}
                            </span>
                          </td>
                          <td style={{ padding: '0.85rem 1rem', fontWeight: 600, color: '#0f172a' }}>
                            {(r.commissionRateBasisPoints / 100).toFixed(1)}%
                          </td>
                          <td style={{ padding: '0.85rem 1rem' }}>
                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                              {isPending && (
                                <button
                                  disabled={actionLoadingId === r.id}
                                  onClick={() => setApprovalModalRest(r)}
                                  style={{
                                    backgroundColor: '#16a34a',
                                    color: '#fff',
                                    border: 'none',
                                    padding: '0.4rem 0.8rem',
                                    borderRadius: '4px',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    fontSize: '0.75rem',
                                  }}
                                >
                                  ✓ Approve
                                </button>
                              )}
                              {isActive && (
                                <button
                                  disabled={actionLoadingId === r.id}
                                  onClick={() => setSuspensionModalRest(r)}
                                  style={{
                                    backgroundColor: '#dc2626',
                                    color: '#fff',
                                    border: 'none',
                                    padding: '0.4rem 0.8rem',
                                    borderRadius: '4px',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    fontSize: '0.75rem',
                                  }}
                                >
                                  ✕ Suspend
                                </button>
                              )}
                              {r.status === 'SUSPENDED' && (
                                <button
                                  disabled={actionLoadingId === r.id}
                                  onClick={() => setApprovalModalRest(r)}
                                  style={{
                                    backgroundColor: '#2563eb',
                                    color: '#fff',
                                    border: 'none',
                                    padding: '0.4rem 0.8rem',
                                    borderRadius: '4px',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    fontSize: '0.75rem',
                                  }}
                                >
                                  Re-Activate
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: CUSTOMERS */}
        {activeTab === 'CUSTOMERS' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '1.5rem' }}>
              <input
                type="text"
                placeholder="Search phone or email..."
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadCustomers()}
                style={{
                  padding: '0.5rem 0.75rem',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.9rem',
                  width: '260px',
                }}
              />
            </div>

            <div style={{ backgroundColor: '#ffffff', borderRadius: '8px', border: '1px solid #e2e8f0', overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.875rem' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
                    <th style={{ padding: '0.85rem 1rem' }}>Customer</th>
                    <th style={{ padding: '0.85rem 1rem' }}>Phone</th>
                    <th style={{ padding: '0.85rem 1rem' }}>Email</th>
                    <th style={{ padding: '0.85rem 1rem' }}>Role</th>
                    <th style={{ padding: '0.85rem 1rem' }}>Status</th>
                    <th style={{ padding: '0.85rem 1rem' }}>Joined</th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map((c) => (
                    <tr key={c.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '0.85rem 1rem', fontWeight: 600, color: '#0f172a' }}>
                        {c.profile?.firstName || 'User'} {c.profile?.lastName || ''}
                      </td>
                      <td style={{ padding: '0.85rem 1rem', color: '#334155' }}>
                        {c.phone || '—'} {c.phoneVerified ? '✅' : ''}
                      </td>
                      <td style={{ padding: '0.85rem 1rem', color: '#334155' }}>
                        {c.email || '—'} {c.emailVerified ? '✅' : ''}
                      </td>
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <span style={{ padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem', backgroundColor: '#e2e8f0' }}>
                          {c.role}
                        </span>
                      </td>
                      <td style={{ padding: '0.85rem 1rem', color: '#16a34a', fontWeight: 600 }}>
                        {c.status}
                      </td>
                      <td style={{ padding: '0.85rem 1rem', color: '#64748b' }}>
                        {new Date(c.createdAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: AUDIT TRAIL */}
        {activeTab === 'AUDIT' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
              <span style={{ fontSize: '0.875rem', fontWeight: 600, color: '#475569' }}>
                Immutable Platform Action Ledger
              </span>
              <button
                onClick={loadAuditLogs}
                style={{
                  padding: '0.5rem 1rem',
                  borderRadius: '6px',
                  backgroundColor: '#0f172a',
                  color: '#fff',
                  border: 'none',
                  fontSize: '0.85rem',
                  cursor: 'pointer',
                }}
              >
                Refresh Log
              </button>
            </div>

            <div style={{ backgroundColor: '#ffffff', borderRadius: '8px', border: '1px solid #e2e8f0', overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
                    <th style={{ padding: '0.75rem 1rem' }}>Timestamp</th>
                    <th style={{ padding: '0.75rem 1rem' }}>Action</th>
                    <th style={{ padding: '0.75rem 1rem' }}>Resource</th>
                    <th style={{ padding: '0.75rem 1rem' }}>Actor</th>
                    <th style={{ padding: '0.75rem 1rem' }}>IP Address</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map((log) => (
                    <tr key={log.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '0.75rem 1rem', color: '#64748b' }}>
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', fontWeight: 700, color: '#0f172a' }}>
                        <code>{log.action}</code>
                      </td>
                      <td style={{ padding: '0.75rem 1rem', color: '#475569' }}>
                        {log.resourceType}: <code style={{ fontSize: '0.75rem' }}>{log.resourceId}</code>
                      </td>
                      <td style={{ padding: '0.75rem 1rem', color: '#475569', fontSize: '0.75rem' }}>
                        {log.actorId}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', color: '#64748b' }}>
                        {log.ipAddress || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: FINANCIAL CONTROLS & LEDGER (Phase 6) */}
        {activeTab === 'FINANCE' && (
          <div>
            {/* Sub-tab Navigation */}
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
              {[
                { id: 'OVERVIEW', label: '📊 Financial Overview & Ledger' },
                { id: 'PAYMENTS', label: '💳 Online Payments' },
                { id: 'CASH', label: '💵 Cash Collections' },
                { id: 'REFUNDS', label: '🔄 Refunds & Overrides' },
                { id: 'SETTLEMENTS', label: '🏦 Restaurant Settlements' },
                { id: 'EXCEPTIONS', label: '⚠️ Reconciliation Exceptions' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setFinanceSubTab(tab.id as any)}
                  style={{
                    padding: '0.5rem 1rem',
                    borderRadius: '6px',
                    fontWeight: 600,
                    fontSize: '0.85rem',
                    border: '1px solid',
                    borderColor: financeSubTab === tab.id ? '#0f172a' : '#cbd5e1',
                    backgroundColor: financeSubTab === tab.id ? '#0f172a' : '#ffffff',
                    color: financeSubTab === tab.id ? '#ffffff' : '#475569',
                    cursor: 'pointer',
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* SUB-TAB 1: OVERVIEW & LEDGER */}
            {financeSubTab === 'OVERVIEW' && (
              <div>
                {financeOverview && (
                  <div>
                    {/* KPI Cards Grid */}
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                        gap: '1rem',
                        marginBottom: '1.5rem',
                      }}
                    >
                      <div style={{ backgroundColor: '#ffffff', padding: '1.25rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                        <div style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 600 }}>CAPTURED ONLINE PAYMENTS</div>
                        <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#047857', marginTop: '0.25rem' }}>
                          ₹{(financeOverview.capturedOnlinePayments.amountPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '0.25rem' }}>
                          {financeOverview.capturedOnlinePayments.count} captured checkouts
                        </div>
                      </div>

                      <div style={{ backgroundColor: '#ffffff', padding: '1.25rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                        <div style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 600 }}>DIRECT CASH COLLECTED</div>
                        <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#2563eb', marginTop: '0.25rem' }}>
                          ₹{(financeOverview.cashCollections.amountPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '0.25rem' }}>
                          {financeOverview.cashCollections.count} restaurant collections
                        </div>
                      </div>

                      <div style={{ backgroundColor: '#ffffff', padding: '1.25rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                        <div style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 600 }}>PROCESSED REFUNDS</div>
                        <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#dc2626', marginTop: '0.25rem' }}>
                          ₹{(financeOverview.processedRefunds.amountPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '0.25rem' }}>
                          {financeOverview.processedRefunds.count} completed refunds
                        </div>
                      </div>

                      <div style={{ backgroundColor: '#ffffff', padding: '1.25rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                        <div style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 600 }}>DISBURSED SETTLEMENTS</div>
                        <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#0f172a', marginTop: '0.25rem' }}>
                          ₹{(financeOverview.disbursedSettlements.netPayoutPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '0.25rem' }}>
                          Fee revenue: ₹{(financeOverview.disbursedSettlements.commissionRevenuePaise / 100).toFixed(2)} | GST: ₹{(financeOverview.disbursedSettlements.taxOnCommissionPaise / 100).toFixed(2)}
                        </div>
                      </div>

                      <div style={{ backgroundColor: '#ffffff', padding: '1.25rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                        <div style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 600 }}>PENDING SETTLEMENT PAYOUTS</div>
                        <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#d97706', marginTop: '0.25rem' }}>
                          ₹{(financeOverview.pendingSettlements.netPayoutPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '0.25rem' }}>
                          {financeOverview.pendingSettlements.count} drafts awaiting disbursement
                        </div>
                      </div>

                      <div style={{ backgroundColor: '#ffffff', padding: '1.25rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                        <div style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 600 }}>RECONCILIATION EXCEPTIONS</div>
                        <div style={{ fontSize: '1.6rem', fontWeight: 800, color: financeOverview.openReconciliationExceptionsCount > 0 ? '#b91c1c' : '#16a34a', marginTop: '0.25rem' }}>
                          {financeOverview.openReconciliationExceptionsCount}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '0.25rem' }}>
                          Open mismatches requiring review
                        </div>
                      </div>
                    </div>

                    {/* General Ledger Balances */}
                    <div style={{ backgroundColor: '#ffffff', borderRadius: '8px', border: '1px solid #e2e8f0', padding: '1.25rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                        <div>
                          <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>General Ledger Chart of Accounts</h3>
                          <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                            Append-only balanced double-entry ledger ensuring Total Debits = Total Credits at all times.
                          </p>
                        </div>
                        <button
                          onClick={loadFinanceOverview}
                          style={{ padding: '0.4rem 0.8rem', borderRadius: '4px', border: '1px solid #cbd5e1', backgroundColor: '#fff', cursor: 'pointer', fontSize: '0.8rem' }}
                        >
                          Refresh Balances
                        </button>
                      </div>

                      <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                        <thead>
                          <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #e2e8f0', color: '#475569' }}>
                            <th style={{ padding: '0.6rem 1rem' }}>Account Code</th>
                            <th style={{ padding: '0.6rem 1rem' }}>Account Name</th>
                            <th style={{ padding: '0.6rem 1rem' }}>Classification</th>
                            <th style={{ padding: '0.6rem 1rem', textAlign: 'right' }}>Debit Balance (₹)</th>
                            <th style={{ padding: '0.6rem 1rem', textAlign: 'right' }}>Credit Balance (₹)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {financeOverview.ledgerAccounts?.map((acc) => (
                            <tr key={acc.code} style={{ borderBottom: '1px solid #f1f5f9' }}>
                              <td style={{ padding: '0.6rem 1rem', fontWeight: 700 }}>
                                <code>{acc.code}</code>
                              </td>
                              <td style={{ padding: '0.6rem 1rem', color: '#1e293b' }}>{acc.name}</td>
                              <td style={{ padding: '0.6rem 1rem' }}>
                                <span style={{ padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 600, backgroundColor: '#f1f5f9', color: '#475569' }}>
                                  {acc.type}
                                </span>
                              </td>
                              <td style={{ padding: '0.6rem 1rem', textAlign: 'right', fontWeight: 600, color: acc.debitBalancePaise > 0 ? '#047857' : '#94a3b8' }}>
                                ₹{(acc.debitBalancePaise / 100).toFixed(2)}
                              </td>
                              <td style={{ padding: '0.6rem 1rem', textAlign: 'right', fontWeight: 600, color: acc.creditBalancePaise > 0 ? '#2563eb' : '#94a3b8' }}>
                                ₹{(acc.creditBalancePaise / 100).toFixed(2)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* SUB-TAB 2: PAYMENTS */}
            {financeSubTab === 'PAYMENTS' && (
              <div style={{ backgroundColor: '#ffffff', borderRadius: '8px', border: '1px solid #e2e8f0', padding: '1.25rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>Customer Checkout Payments</h3>
                  <button
                    onClick={loadFinancePayments}
                    style={{ padding: '0.4rem 0.8rem', borderRadius: '4px', border: '1px solid #cbd5e1', backgroundColor: '#fff', cursor: 'pointer', fontSize: '0.8rem' }}
                  >
                    Refresh
                  </button>
                </div>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #e2e8f0', color: '#475569' }}>
                      <th style={{ padding: '0.6rem 1rem' }}>Checkout Code</th>
                      <th style={{ padding: '0.6rem 1rem' }}>Amount (₹)</th>
                      <th style={{ padding: '0.6rem 1rem' }}>Method</th>
                      <th style={{ padding: '0.6rem 1rem' }}>Payment Status</th>
                      <th style={{ padding: '0.6rem 1rem' }}>Gateway IDs</th>
                      <th style={{ padding: '0.6rem 1rem' }}>Created At</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((p) => (
                      <tr key={p.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '0.6rem 1rem', fontWeight: 700 }}>
                          <code>{p.checkout?.checkoutCode || p.checkoutId.substring(0, 8)}</code>
                        </td>
                        <td style={{ padding: '0.6rem 1rem', fontWeight: 700, color: '#0f172a' }}>
                          ₹{(p.amountPaise / 100).toFixed(2)}
                        </td>
                        <td style={{ padding: '0.6rem 1rem' }}>
                          <span style={{ padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 600, backgroundColor: p.paymentMethod === 'ONLINE_RAZORPAY' ? '#ecfdf5' : '#eff6ff', color: p.paymentMethod === 'ONLINE_RAZORPAY' ? '#065f46' : '#1e40af' }}>
                            {p.paymentMethod}
                          </span>
                        </td>
                        <td style={{ padding: '0.6rem 1rem' }}>
                          <span style={{ padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 600, backgroundColor: p.status === 'CAPTURED' ? '#dcfce7' : p.status === 'REFUNDED' ? '#fee2e2' : '#fef9c3', color: p.status === 'CAPTURED' ? '#166534' : p.status === 'REFUNDED' ? '#991b1b' : '#854d0e' }}>
                            {p.status}
                          </span>
                        </td>
                        <td style={{ padding: '0.6rem 1rem', fontSize: '0.75rem', color: '#64748b' }}>
                          {p.gatewayPaymentId ? `Pay: ${p.gatewayPaymentId}` : p.gatewayOrderId ? `Order: ${p.gatewayOrderId}` : '—'}
                        </td>
                        <td style={{ padding: '0.6rem 1rem', color: '#64748b' }}>
                          {new Date(p.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                    {payments.length === 0 && (
                      <tr>
                        <td colSpan={6} style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8' }}>
                          No payment records found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* SUB-TAB 3: CASH COLLECTIONS */}
            {financeSubTab === 'CASH' && (
              <div style={{ backgroundColor: '#ffffff', borderRadius: '8px', border: '1px solid #e2e8f0', padding: '1.25rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>Restaurant Cash Collections</h3>
                  <button
                    onClick={loadCashCollections}
                    style={{ padding: '0.4rem 0.8rem', borderRadius: '4px', border: '1px solid #cbd5e1', backgroundColor: '#fff', cursor: 'pointer', fontSize: '0.8rem' }}
                  >
                    Refresh
                  </button>
                </div>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #e2e8f0', color: '#475569' }}>
                      <th style={{ padding: '0.6rem 1rem' }}>Order Number</th>
                      <th style={{ padding: '0.6rem 1rem' }}>Restaurant</th>
                      <th style={{ padding: '0.6rem 1rem' }}>Collected (₹)</th>
                      <th style={{ padding: '0.6rem 1rem' }}>Collected By</th>
                      <th style={{ padding: '0.6rem 1rem' }}>Notes</th>
                      <th style={{ padding: '0.6rem 1rem' }}>Timestamp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cashCollections.map((c) => (
                      <tr key={c.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '0.6rem 1rem', fontWeight: 700 }}>
                          <code>{c.order?.orderNumber || c.orderId.substring(0, 8)}</code>
                        </td>
                        <td style={{ padding: '0.6rem 1rem', color: '#1e293b' }}>
                          {c.order?.restaurant?.name || 'Restaurant'}
                        </td>
                        <td style={{ padding: '0.6rem 1rem', fontWeight: 700, color: '#2563eb' }}>
                          ₹{(c.amountCollectedPaise / 100).toFixed(2)}
                        </td>
                        <td style={{ padding: '0.6rem 1rem', color: '#475569' }}>
                          {c.collector?.profile?.firstName ? `${c.collector.profile.firstName} ${c.collector.profile.lastName || ''}` : 'Staff Member'}
                        </td>
                        <td style={{ padding: '0.6rem 1rem', color: '#64748b' }}>{c.notes || '—'}</td>
                        <td style={{ padding: '0.6rem 1rem', color: '#64748b' }}>
                          {new Date(c.collectedAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                    {cashCollections.length === 0 && (
                      <tr>
                        <td colSpan={6} style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8' }}>
                          No cash collection events recorded.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* SUB-TAB 4: REFUNDS & OVERRIDES */}
            {financeSubTab === 'REFUNDS' && (
              <div>
                {/* Admin Manual Refund Override Card */}
                <div style={{ backgroundColor: '#ffffff', borderRadius: '8px', border: '1px solid #fed7aa', padding: '1.25rem', marginBottom: '1.5rem' }}>
                  <h3 style={{ margin: '0 0 0.5rem 0', fontSize: '1rem', color: '#c2410c' }}>
                    ⚡ Execute Administrative Manual Refund Override
                  </h3>
                  <p style={{ margin: '0 0 1rem 0', fontSize: '0.8rem', color: '#7c2d12' }}>
                    Authoritative override to refund online payments for specific child orders. Initiates immediate gateway payout and writes audit + general ledger entries.
                  </p>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem', alignItems: 'flex-end' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: '#334155', marginBottom: '0.25rem' }}>
                        Order UUID
                      </label>
                      <input
                        type="text"
                        value={refundOverrideForm.orderId}
                        onChange={(e) => setRefundOverrideForm((prev) => ({ ...prev, orderId: e.target.value }))}
                        placeholder="e.g. 550e8400-e29b-41d4-a716-446655440000"
                        style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: '#334155', marginBottom: '0.25rem' }}>
                        Amount in Rupees (₹)
                      </label>
                      <input
                        type="number"
                        min="1"
                        step="0.01"
                        value={refundOverrideForm.amountRupees}
                        onChange={(e) => setRefundOverrideForm((prev) => ({ ...prev, amountRupees: e.target.value }))}
                        placeholder="e.g. 240.00"
                        style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: '#334155', marginBottom: '0.25rem' }}>
                        Reason for Refund Override
                      </label>
                      <input
                        type="text"
                        value={refundOverrideForm.reason}
                        onChange={(e) => setRefundOverrideForm((prev) => ({ ...prev, reason: e.target.value }))}
                        placeholder="Customer dispute / Quality compensation"
                        style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                      />
                    </div>
                    <div>
                      <button
                        onClick={handleOverrideRefund}
                        disabled={!refundOverrideForm.orderId || !refundOverrideForm.amountRupees || loading}
                        style={{
                          width: '100%',
                          padding: '0.55rem 1rem',
                          borderRadius: '4px',
                          border: 'none',
                          backgroundColor: '#ea580c',
                          color: '#fff',
                          fontWeight: 700,
                          fontSize: '0.85rem',
                          cursor: refundOverrideForm.orderId && refundOverrideForm.amountRupees ? 'pointer' : 'not-allowed',
                        }}
                      >
                        Execute Refund
                      </button>
                    </div>
                  </div>
                </div>

                {/* Refunds Table */}
                <div style={{ backgroundColor: '#ffffff', borderRadius: '8px', border: '1px solid #e2e8f0', padding: '1.25rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>Child-Order Refund Ledger</h3>
                    <button
                      onClick={loadRefunds}
                      style={{ padding: '0.4rem 0.8rem', borderRadius: '4px', border: '1px solid #cbd5e1', backgroundColor: '#fff', cursor: 'pointer', fontSize: '0.8rem' }}
                    >
                      Refresh
                    </button>
                  </div>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #e2e8f0', color: '#475569' }}>
                        <th style={{ padding: '0.6rem 1rem' }}>Refund ID</th>
                        <th style={{ padding: '0.6rem 1rem' }}>Order Number</th>
                        <th style={{ padding: '0.6rem 1rem' }}>Restaurant</th>
                        <th style={{ padding: '0.6rem 1rem' }}>Amount (₹)</th>
                        <th style={{ padding: '0.6rem 1rem' }}>Status</th>
                        <th style={{ padding: '0.6rem 1rem' }}>Gateway Ref</th>
                        <th style={{ padding: '0.6rem 1rem' }}>Reason</th>
                        <th style={{ padding: '0.6rem 1rem' }}>Timestamp</th>
                      </tr>
                    </thead>
                    <tbody>
                      {refunds.map((r) => (
                        <tr key={r.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '0.6rem 1rem', fontWeight: 700 }}>
                            <code>{r.id.substring(0, 8)}</code>
                          </td>
                          <td style={{ padding: '0.6rem 1rem' }}>
                            <code>{r.order?.orderNumber || r.orderId?.substring(0, 8) || '—'}</code>
                          </td>
                          <td style={{ padding: '0.6rem 1rem', color: '#1e293b' }}>
                            {r.order?.restaurant?.name || '—'}
                          </td>
                          <td style={{ padding: '0.6rem 1rem', fontWeight: 700, color: '#dc2626' }}>
                            ₹{(r.amountPaise / 100).toFixed(2)}
                          </td>
                          <td style={{ padding: '0.6rem 1rem' }}>
                            <span style={{ padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 600, backgroundColor: r.status === 'PROCESSED' ? '#dcfce7' : r.status === 'FAILED' ? '#fee2e2' : '#fef9c3', color: r.status === 'PROCESSED' ? '#166534' : r.status === 'FAILED' ? '#991b1b' : '#854d0e' }}>
                              {r.status}
                            </span>
                          </td>
                          <td style={{ padding: '0.6rem 1rem', fontSize: '0.75rem', color: '#64748b' }}>
                            {r.gatewayRefundId || 'Pending'}
                          </td>
                          <td style={{ padding: '0.6rem 1rem', color: '#475569' }}>{r.reason || '—'}</td>
                          <td style={{ padding: '0.6rem 1rem', color: '#64748b' }}>
                            {new Date(r.createdAt).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                      {refunds.length === 0 && (
                        <tr>
                          <td colSpan={8} style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8' }}>
                            No refund records found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* SUB-TAB 5: SETTLEMENTS */}
            {financeSubTab === 'SETTLEMENTS' && (
              <div style={{ backgroundColor: '#ffffff', borderRadius: '8px', border: '1px solid #e2e8f0', padding: '1.25rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>Restaurant Settlement Batches</h3>
                    <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                      Calculates Gross - CashCollected - Refunds - PlatformCommission - GST = Net Payout.
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button
                      onClick={() => setShowBatchModal(true)}
                      style={{ padding: '0.5rem 1rem', borderRadius: '6px', backgroundColor: '#047857', color: '#fff', border: 'none', fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer' }}
                    >
                      + Generate Settlement Batch
                    </button>
                    <button
                      onClick={loadSettlements}
                      style={{ padding: '0.5rem 0.8rem', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#fff', cursor: 'pointer', fontSize: '0.85rem' }}
                    >
                      Refresh
                    </button>
                  </div>
                </div>

                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #e2e8f0', color: '#475569' }}>
                      <th style={{ padding: '0.6rem 0.75rem' }}>Reference</th>
                      <th style={{ padding: '0.6rem 0.75rem' }}>Restaurant</th>
                      <th style={{ padding: '0.6rem 0.75rem', textAlign: 'right' }}>Gross (₹)</th>
                      <th style={{ padding: '0.6rem 0.75rem', textAlign: 'right' }}>Cash Deduct (₹)</th>
                      <th style={{ padding: '0.6rem 0.75rem', textAlign: 'right' }}>Commission (₹)</th>
                      <th style={{ padding: '0.6rem 0.75rem', textAlign: 'right' }}>Net Payout (₹)</th>
                      <th style={{ padding: '0.6rem 0.75rem' }}>Status</th>
                      <th style={{ padding: '0.6rem 0.75rem' }}>UTR / Reference</th>
                      <th style={{ padding: '0.6rem 0.75rem', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {settlements.map((s) => (
                      <tr key={s.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '0.6rem 0.75rem', fontWeight: 700 }}>
                          <code>{s.settlementReference}</code>
                        </td>
                        <td style={{ padding: '0.6rem 0.75rem', color: '#1e293b' }}>
                          {s.restaurant?.name || 'Restaurant'}
                        </td>
                        <td style={{ padding: '0.6rem 0.75rem', textAlign: 'right' }}>
                          ₹{(s.grossOrderValuePaise / 100).toFixed(2)}
                        </td>
                        <td style={{ padding: '0.6rem 0.75rem', textAlign: 'right', color: '#2563eb' }}>
                          -₹{(s.cashCollectedPaise / 100).toFixed(2)}
                        </td>
                        <td style={{ padding: '0.6rem 0.75rem', textAlign: 'right', color: '#64748b' }}>
                          -₹{((s.platformCommissionPaise + s.taxOnCommissionPaise) / 100).toFixed(2)}
                        </td>
                        <td style={{ padding: '0.6rem 0.75rem', textAlign: 'right', fontWeight: 800, color: '#047857' }}>
                          ₹{(s.netPayoutPaise / 100).toFixed(2)}
                        </td>
                        <td style={{ padding: '0.6rem 0.75rem' }}>
                          <span
                            style={{
                              padding: '0.2rem 0.5rem',
                              borderRadius: '4px',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              backgroundColor:
                                s.status === 'DISBURSED'
                                  ? '#dcfce7'
                                  : s.status === 'APPROVED'
                                  ? '#dbeafe'
                                  : s.status === 'BLOCKED_PENDING_POLICY'
                                  ? '#fee2e2'
                                  : '#fef9c3',
                              color:
                                s.status === 'DISBURSED'
                                  ? '#166534'
                                  : s.status === 'APPROVED'
                                  ? '#1e40af'
                                  : s.status === 'BLOCKED_PENDING_POLICY'
                                  ? '#991b1b'
                                  : '#854d0e',
                            }}
                          >
                            {s.status}
                          </span>
                          {s.policyBlockedReason && (
                            <div style={{ fontSize: '0.7rem', color: '#dc2626', marginTop: '0.2rem' }}>
                              {s.policyBlockedReason}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '0.6rem 0.75rem', fontSize: '0.75rem', color: '#64748b' }}>
                          {s.payoutTransactionRef || '—'}
                        </td>
                        <td style={{ padding: '0.6rem 0.75rem', textAlign: 'right' }}>
                          <div style={{ display: 'flex', gap: '0.35rem', justifyContent: 'flex-end' }}>
                            {s.status === 'DRAFT' && (
                              <button
                                onClick={() => handleApproveSettlement(s.id)}
                                disabled={actionLoadingId === s.id}
                                style={{ padding: '0.3rem 0.6rem', borderRadius: '4px', backgroundColor: '#2563eb', color: '#fff', border: 'none', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}
                              >
                                Approve
                              </button>
                            )}
                            {s.status === 'APPROVED' && (
                              <button
                                onClick={() => setDisburseModalSettlement(s)}
                                style={{ padding: '0.3rem 0.6rem', borderRadius: '4px', backgroundColor: '#047857', color: '#fff', border: 'none', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}
                              >
                                Record Payout
                              </button>
                            )}
                            {s.status !== 'DISBURSED' && s.status !== 'CANCELLED' && (
                              <button
                                onClick={() => handleCancelSettlement(s.id)}
                                disabled={actionLoadingId === s.id}
                                style={{ padding: '0.3rem 0.6rem', borderRadius: '4px', backgroundColor: '#f1f5f9', color: '#dc2626', border: '1px solid #cbd5e1', fontSize: '0.75rem', cursor: 'pointer' }}
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {settlements.length === 0 && (
                      <tr>
                        <td colSpan={9} style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8' }}>
                          No settlement records generated yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* SUB-TAB 6: RECONCILIATION EXCEPTIONS */}
            {financeSubTab === 'EXCEPTIONS' && (
              <div style={{ backgroundColor: '#ffffff', borderRadius: '8px', border: '1px solid #e2e8f0', padding: '1.25rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>Payment Reconciliation Exceptions</h3>
                    <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                      Identifies amount mismatches, orphan gateway captures, or ambiguous payment states flagged by background reconciliation.
                    </p>
                  </div>
                  <button
                    onClick={loadExceptions}
                    style={{ padding: '0.4rem 0.8rem', borderRadius: '4px', border: '1px solid #cbd5e1', backgroundColor: '#fff', cursor: 'pointer', fontSize: '0.8rem' }}
                  >
                    Refresh
                  </button>
                </div>

                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #e2e8f0', color: '#475569' }}>
                      <th style={{ padding: '0.6rem 1rem' }}>Exception ID</th>
                      <th style={{ padding: '0.6rem 1rem' }}>Type</th>
                      <th style={{ padding: '0.6rem 1rem' }}>Expected (₹)</th>
                      <th style={{ padding: '0.6rem 1rem' }}>Actual (₹)</th>
                      <th style={{ padding: '0.6rem 1rem' }}>Gateway IDs</th>
                      <th style={{ padding: '0.6rem 1rem' }}>Status</th>
                      <th style={{ padding: '0.6rem 1rem' }}>Resolution Notes</th>
                      <th style={{ padding: '0.6rem 1rem', textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {exceptions.map((ex) => (
                      <tr key={ex.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '0.6rem 1rem', fontWeight: 700 }}>
                          <code>{ex.id.substring(0, 8)}</code>
                        </td>
                        <td style={{ padding: '0.6rem 1rem', fontWeight: 600, color: '#b91c1c' }}>
                          <code>{ex.exceptionType}</code>
                        </td>
                        <td style={{ padding: '0.6rem 1rem' }}>
                          {ex.expectedAmountPaise ? `₹${(ex.expectedAmountPaise / 100).toFixed(2)}` : '—'}
                        </td>
                        <td style={{ padding: '0.6rem 1rem', fontWeight: 700, color: '#dc2626' }}>
                          {ex.actualAmountPaise ? `₹${(ex.actualAmountPaise / 100).toFixed(2)}` : '—'}
                        </td>
                        <td style={{ padding: '0.6rem 1rem', fontSize: '0.75rem', color: '#64748b' }}>
                          {ex.gatewayPaymentId ? `Pay: ${ex.gatewayPaymentId}` : ex.gatewayOrderId ? `Order: ${ex.gatewayOrderId}` : '—'}
                        </td>
                        <td style={{ padding: '0.6rem 1rem' }}>
                          <span style={{ padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 700, backgroundColor: ex.status === 'RESOLVED' ? '#dcfce7' : '#fee2e2', color: ex.status === 'RESOLVED' ? '#166534' : '#991b1b' }}>
                            {ex.status}
                          </span>
                        </td>
                        <td style={{ padding: '0.6rem 1rem', color: '#64748b', fontSize: '0.8rem' }}>
                          {ex.resolutionNotes || '—'}
                        </td>
                        <td style={{ padding: '0.6rem 1rem', textAlign: 'right' }}>
                          {ex.status === 'OPEN' && (
                            <button
                              onClick={() => setResolveModalException(ex)}
                              style={{ padding: '0.3rem 0.6rem', borderRadius: '4px', backgroundColor: '#0f172a', color: '#fff', border: 'none', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}
                            >
                              Resolve
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                    {exceptions.length === 0 && (
                      <tr>
                        <td colSpan={8} style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8' }}>
                          No reconciliation exceptions recorded.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* FINANCE MODAL 1: GENERATE SETTLEMENT BATCH */}
      {showBatchModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', zIndex: 50 }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '8px', maxWidth: '480px', width: '100%', padding: '1.5rem' }}>
            <h3 style={{ margin: '0 0 1rem 0', color: '#0f172a' }}>Generate Restaurant Settlement Batch</h3>
            <p style={{ color: '#475569', fontSize: '0.85rem' }}>
              Aggregates all fulfilled orders not yet settled, deducting cash collected, platform commission and GST.
            </p>
            <div style={{ margin: '1rem 0' }}>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                Period Start (ISO Timestamp)
              </label>
              <input
                type="text"
                value={batchForm.periodStart}
                onChange={(e) => setBatchForm((prev) => ({ ...prev, periodStart: e.target.value }))}
                style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
              />
            </div>
            <div style={{ margin: '1rem 0' }}>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                Period End (ISO Timestamp)
              </label>
              <input
                type="text"
                value={batchForm.periodEnd}
                onChange={(e) => setBatchForm((prev) => ({ ...prev, periodEnd: e.target.value }))}
                style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
              />
            </div>
            <div style={{ margin: '1rem 0' }}>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                Optional Restaurant UUID (Leave blank for all active)
              </label>
              <input
                type="text"
                value={batchForm.restaurantId}
                onChange={(e) => setBatchForm((prev) => ({ ...prev, restaurantId: e.target.value }))}
                placeholder="e.g. c1a2b3d4-0000-0000-0000-000000000001"
                style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
              <button
                onClick={() => setShowBatchModal(false)}
                style={{ padding: '0.5rem 1rem', borderRadius: '4px', border: '1px solid #cbd5e1', backgroundColor: '#fff', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                onClick={handleGenerateBatch}
                disabled={loading}
                style={{ padding: '0.5rem 1rem', borderRadius: '4px', backgroundColor: '#047857', color: '#fff', border: 'none', fontWeight: 600, cursor: 'pointer' }}
              >
                {loading ? 'Generating...' : 'Generate Batch'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FINANCE MODAL 2: DISBURSE SETTLEMENT PAYOUT */}
      {disburseModalSettlement && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', zIndex: 50 }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '8px', maxWidth: '480px', width: '100%', padding: '1.5rem' }}>
            <h3 style={{ margin: '0 0 0.5rem 0', color: '#047857' }}>Record Bank Disbursement</h3>
            <p style={{ color: '#475569', fontSize: '0.85rem', margin: '0 0 1rem 0' }}>
              Settlement Ref: <code>{disburseModalSettlement.settlementReference}</code> | Net Payout: ₹{(disburseModalSettlement.netPayoutPaise / 100).toFixed(2)}
            </p>
            <div style={{ margin: '1rem 0' }}>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                Bank Transfer Reference / UTR Number *
              </label>
              <input
                type="text"
                required
                value={disburseForm.payoutTransactionRef}
                onChange={(e) => setDisburseForm((prev) => ({ ...prev, payoutTransactionRef: e.target.value }))}
                placeholder="e.g. UTR20261117987654321"
                style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
              />
            </div>
            <div style={{ margin: '1rem 0' }}>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                Disbursement Notes
              </label>
              <textarea
                rows={2}
                value={disburseForm.notes}
                onChange={(e) => setDisburseForm((prev) => ({ ...prev, notes: e.target.value }))}
                placeholder="Transferred via NEFT/RTGS to registered merchant account"
                style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
              <button
                onClick={() => setDisburseModalSettlement(null)}
                style={{ padding: '0.5rem 1rem', borderRadius: '4px', border: '1px solid #cbd5e1', backgroundColor: '#fff', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                onClick={handleDisburseSettlement}
                disabled={!disburseForm.payoutTransactionRef.trim() || actionLoadingId === disburseModalSettlement.id}
                style={{
                  padding: '0.5rem 1rem',
                  borderRadius: '4px',
                  backgroundColor: '#047857',
                  color: '#fff',
                  border: 'none',
                  fontWeight: 600,
                  cursor: disburseForm.payoutTransactionRef.trim() ? 'pointer' : 'not-allowed',
                }}
              >
                Confirm Disbursement
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FINANCE MODAL 3: RESOLVE RECONCILIATION EXCEPTION */}
      {resolveModalException && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', zIndex: 50 }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '8px', maxWidth: '480px', width: '100%', padding: '1.5rem' }}>
            <h3 style={{ margin: '0 0 0.5rem 0', color: '#0f172a' }}>Resolve Reconciliation Exception</h3>
            <p style={{ color: '#475569', fontSize: '0.85rem', margin: '0 0 1rem 0' }}>
              Exception: <code>{resolveModalException.id}</code> ({resolveModalException.exceptionType})
            </p>
            <div style={{ margin: '1rem 0' }}>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                Resolution Explanation & Action Taken *
              </label>
              <textarea
                rows={3}
                required
                value={resolutionNotes}
                onChange={(e) => setResolutionNotes(e.target.value)}
                placeholder="Explained mismatch, verified customer receipt on Razorpay dashboard, manually adjusted ledger."
                style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
              <button
                onClick={() => setResolveModalException(null)}
                style={{ padding: '0.5rem 1rem', borderRadius: '4px', border: '1px solid #cbd5e1', backgroundColor: '#fff', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                onClick={handleResolveException}
                disabled={!resolutionNotes.trim() || actionLoadingId === resolveModalException.id}
                style={{
                  padding: '0.5rem 1rem',
                  borderRadius: '4px',
                  backgroundColor: '#0f172a',
                  color: '#fff',
                  border: 'none',
                  fontWeight: 600,
                  cursor: resolutionNotes.trim() ? 'pointer' : 'not-allowed',
                }}
              >
                Mark Resolved
              </button>
            </div>
          </div>
        </div>
      )}

      {/* APPROVAL MODAL */}
      {approvalModalRest && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
        >
          <div style={{ backgroundColor: '#ffffff', borderRadius: '8px', maxWidth: '440px', width: '100%', padding: '1.5rem' }}>
            <h3 style={{ margin: '0 0 1rem 0' }}>Approve Restaurant: {approvalModalRest.name}</h3>
            <p style={{ color: '#475569', fontSize: '0.85rem' }}>
              Approving will activate discovery, enabling customers across Bengaluru to view menus and place live orders.
            </p>
            <div style={{ margin: '1rem 0' }}>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                Commission Rate (%)
              </label>
              <input
                type="number"
                min="0"
                max="50"
                step="0.5"
                value={commissionRatePercent}
                onChange={(e) => setCommissionRatePercent(Number(e.target.value))}
                style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
              />
            </div>
            <div style={{ margin: '1rem 0' }}>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                Audit Approval Notes
              </label>
              <textarea
                rows={2}
                value={approvalNotes}
                onChange={(e) => setApprovalNotes(e.target.value)}
                placeholder="KYC verified, FSSAI valid"
                style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button
                onClick={() => setApprovalModalRest(null)}
                style={{ padding: '0.5rem 1rem', borderRadius: '4px', border: '1px solid #cbd5e1', backgroundColor: '#fff', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                onClick={handleApprove}
                style={{ padding: '0.5rem 1rem', borderRadius: '4px', backgroundColor: '#16a34a', color: '#fff', border: 'none', fontWeight: 600, cursor: 'pointer' }}
              >
                Confirm Approval
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUSPENSION MODAL */}
      {suspensionModalRest && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
        >
          <div style={{ backgroundColor: '#ffffff', borderRadius: '8px', maxWidth: '440px', width: '100%', padding: '1.5rem' }}>
            <h3 style={{ margin: '0 0 1rem 0', color: '#991b1b' }}>Suspend Restaurant: {suspensionModalRest.name}</h3>
            <p style={{ color: '#475569', fontSize: '0.85rem' }}>
              Suspending immediately removes the restaurant from customer discovery and halts order acceptance.
            </p>
            <div style={{ margin: '1rem 0' }}>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                Suspension Reason
              </label>
              <textarea
                required
                rows={3}
                value={suspensionReason}
                onChange={(e) => setSuspensionReason(e.target.value)}
                placeholder="e.g. FSSAI compliance expiry or repeated order cancellations"
                style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button
                onClick={() => setSuspensionModalRest(null)}
                style={{ padding: '0.5rem 1rem', borderRadius: '4px', border: '1px solid #cbd5e1', backgroundColor: '#fff', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                onClick={handleSuspend}
                disabled={!suspensionReason.trim()}
                style={{
                  padding: '0.5rem 1rem',
                  borderRadius: '4px',
                  backgroundColor: '#dc2626',
                  color: '#fff',
                  border: 'none',
                  fontWeight: 600,
                  cursor: suspensionReason.trim() ? 'pointer' : 'not-allowed',
                }}
              >
                Confirm Suspension
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
