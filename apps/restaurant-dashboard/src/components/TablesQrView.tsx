'use client';

import React, { useState } from 'react';
import { TableQrInfo, TableQrApiClient } from '@/lib/api';
import { QrCode, Plus, Users, Trash2, Pencil, Ban, Copy, X } from 'lucide-react';

interface TablesQrViewProps {
  restaurantId: string;
  token: string;
  tables: TableQrInfo[];
  onRefresh: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function TablesQrView({
  restaurantId,
  token,
  tables,
  onRefresh,
  onNotify,
}: TablesQrViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TableQrInfo | null>(null);
  const [form, setForm] = useState({ tableNumber: '', seatingCapacity: 4, sectionName: 'Main Hall', isActive: true });
  const [qrBanner, setQrBanner] = useState<{ tableNumber: string; token: string } | null>(null);

  const openCreate = () => {
    setEditing(null);
    setForm({ tableNumber: '', seatingCapacity: 4, sectionName: 'Main Hall', isActive: true });
    setModalOpen(true);
  };

  const openEdit = (t: TableQrInfo) => {
    setEditing(t);
    setForm({
      tableNumber: t.tableNumber,
      seatingCapacity: t.seatingCapacity,
      sectionName: t.sectionName || 'Main Hall',
      isActive: t.isActive,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        const tableId = editing.id || editing.tableId || '';
        await TableQrApiClient.updateTable(restaurantId, tableId, form, token);
        onNotify(`Updated table ${form.tableNumber}`);
      } else {
        await TableQrApiClient.createTable(restaurantId, form, token);
        onNotify(`Created table ${form.tableNumber}`);
      }
      setModalOpen(false);
      onRefresh();
    } catch (err: any) {
      onNotify(err.message || 'Failed to save table', true);
    }
  };

  const handleGenerateQr = async (t: TableQrInfo) => {
    try {
      const tableId = t.id || t.tableId || '';
      const res = await TableQrApiClient.generateTableQr(restaurantId, tableId, token);
      const qrToken = res.qrToken || res.token || '';
      setQrBanner({ tableNumber: t.tableNumber, token: qrToken });
      onNotify(`Generated QR token for Table ${t.tableNumber}`);
      onRefresh();
    } catch (err: any) {
      onNotify(err.message || 'Failed to generate QR', true);
    }
  };

  const handleRevokeQr = async (t: TableQrInfo) => {
    try {
      const tableId = t.id || t.tableId || '';
      await TableQrApiClient.revokeTableQr(restaurantId, tableId, token);
      onNotify(`Revoked QR tokens for Table ${t.tableNumber}`);
      onRefresh();
    } catch (err: any) {
      onNotify(err.message || 'Failed to revoke QR', true);
    }
  };

  const handleDelete = async (t: TableQrInfo) => {
    if (!confirm(`Delete Table ${t.tableNumber}?`)) return;
    try {
      const tableId = t.id || t.tableId || '';
      await TableQrApiClient.deleteTable(restaurantId, tableId, token);
      onNotify(`Deleted Table ${t.tableNumber}`);
      onRefresh();
    } catch (err: any) {
      onNotify(err.message || 'Failed to delete table', true);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Tables & Dine-In QR Codes</h1>
          <p className="text-xs text-slate-500">Manage dining tables and generate signed QR ordering tokens</p>
        </div>
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#ff334b] hover:bg-[#e0283f] text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Table
        </button>
      </div>

      {qrBanner && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-emerald-900">QR Token Ready for Table {qrBanner.tableNumber}</p>
            <p className="text-[11px] font-mono text-emerald-700 break-all mt-0.5">{qrBanner.token}</p>
          </div>
          <button
            onClick={() => {
              navigator.clipboard.writeText(qrBanner.token);
              onNotify('QR token copied to clipboard');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy Token
          </button>
        </div>
      )}

      {tables.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
          <QrCode className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-700">No tables configured</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {tables.map((t) => (
            <div key={t.id} className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-base font-bold text-slate-900">Table {t.tableNumber}</span>
                  <p className="text-xs text-slate-500 mt-0.5">{t.sectionName || 'General'}</p>
                  <p className="text-xs text-slate-500 inline-flex items-center gap-1 mt-1">
                    <Users className="w-3.5 h-3.5" /> {t.seatingCapacity} seats
                  </p>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    t.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {t.isActive ? 'ACTIVE' : 'INACTIVE'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
                <button
                  onClick={() => handleGenerateQr(t)}
                  className="flex-1 py-1.5 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  Generate QR
                </button>
                <button
                  onClick={() => handleRevokeQr(t)}
                  title="Revoke QR"
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-amber-600 cursor-pointer"
                >
                  <Ban className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => openEdit(t)}
                  title="Edit"
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => handleDelete(t)}
                  title="Delete"
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleSave} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">{editing ? 'Edit Table' : 'Add Dining Table'}</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Table Number</label>
              <input
                required
                value={form.tableNumber}
                onChange={(e) => setForm({ ...form, tableNumber: e.target.value })}
                placeholder="e.g., T-1"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Seating Capacity</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.seatingCapacity}
                  onChange={(e) => setForm({ ...form, seatingCapacity: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Section</label>
                <input
                  value={form.sectionName}
                  onChange={(e) => setForm({ ...form, sectionName: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#ff334b] text-white text-xs font-semibold">
                Save Table
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
