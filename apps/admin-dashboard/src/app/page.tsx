'use client';

import React, { useState, useEffect } from 'react';
import {
  AdminApiClient,
  AdminRestaurant,
  AdminCustomer,
  AuditLogEntry,
  RestaurantStatus,
} from '../lib/api';

export default function AdminDashboardPage() {
  const [token, setToken] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'RESTAURANTS' | 'CUSTOMERS' | 'AUDIT'>('RESTAURANTS');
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
    }
  }, [token, activeTab, statusFilter, auditActionFilter]);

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
      </div>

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
