'use client';

import React, { useState, useEffect, useCallback } from 'react';
import QRCode from 'qrcode';
import { TableQrInfo, TableQrApiClient } from '@/lib/api';
import {
  QrCode,
  Plus,
  Users,
  Trash2,
  Pencil,
  Ban,
  Copy,
  X,
  Download,
  Printer,
  ExternalLink,
  Sparkles,
} from 'lucide-react';

const WEB_LANDING_URL =
  process.env.NEXT_PUBLIC_WEB_LANDING_URL || 'http://localhost:3004';

interface StoredQr {
  token: string;
  url: string;
  dataUrl: string;
}

interface TablesQrViewProps {
  restaurantId: string;
  restaurantName?: string;
  token: string;
  tables: TableQrInfo[];
  onRefresh: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function TablesQrView({
  restaurantId,
  restaurantName = 'YOTERS Partner',
  token,
  tables,
  onRefresh,
  onNotify,
}: TablesQrViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TableQrInfo | null>(null);
  const [form, setForm] = useState({
    tableNumber: '',
    seatingCapacity: 4,
    sectionName: 'Main Hall',
    isActive: true,
  });
  const [qrMap, setQrMap] = useState<Record<string, StoredQr>>({});
  const [generatingAll, setGeneratingAll] = useState(false);

  const storageKey = `yoters_table_qrs_${restaurantId}`;

  useEffect(() => {
    if (typeof window === 'undefined' || !restaurantId) return;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        setQrMap(JSON.parse(raw));
      } else {
        setQrMap({});
      }
    } catch {
      setQrMap({});
    }
  }, [restaurantId, storageKey]);

  const persistQrMap = useCallback(
    (next: Record<string, StoredQr>) => {
      setQrMap(next);
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          // ignore quota error
        }
      }
    },
    [storageKey],
  );

  const buildTableUrl = (t: TableQrInfo, qrToken: string) => {
    const tableId = t.id || t.tableId || '';
    return `${WEB_LANDING_URL}/r/${restaurantId}?table=${encodeURIComponent(
      tableId,
    )}&tableNo=${encodeURIComponent(t.tableNumber)}&token=${encodeURIComponent(
      qrToken,
    )}`;
  };

  const openCreate = () => {
    setEditing(null);
    setForm({
      tableNumber: '',
      seatingCapacity: 4,
      sectionName: 'Main Hall',
      isActive: true,
    });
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
        onNotify(`Updated Table ${form.tableNumber}`);
      } else {
        await TableQrApiClient.createTable(restaurantId, form, token);
        onNotify(`Created Table ${form.tableNumber}`);
      }
      setModalOpen(false);
      onRefresh();
    } catch (err: any) {
      onNotify(err.message || 'Failed to save table', true);
    }
  };

  const generateQrForTable = async (
    t: TableQrInfo,
    currentMap: Record<string, StoredQr>,
  ): Promise<Record<string, StoredQr>> => {
    const tableId = t.id || t.tableId || '';
    const res = await TableQrApiClient.generateTableQr(
      restaurantId,
      tableId,
      token,
    );
    const qrToken = res.qrToken || res.token || '';
    const url = buildTableUrl(t, qrToken);
    const dataUrl = await QRCode.toDataURL(url, {
      width: 512,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    });
    return {
      ...currentMap,
      [tableId]: { token: qrToken, url, dataUrl },
    };
  };

  const handleGenerateQr = async (t: TableQrInfo) => {
    try {
      const nextMap = await generateQrForTable(t, qrMap);
      persistQrMap(nextMap);
      onNotify(`Generated scannable QR code for Table ${t.tableNumber}`);
      onRefresh();
    } catch (err: any) {
      onNotify(err.message || 'Failed to generate QR', true);
    }
  };

  const handleGenerateAllQrs = async () => {
    if (tables.length === 0) return;
    setGeneratingAll(true);
    try {
      let nextMap = { ...qrMap };
      for (const t of tables) {
        const tableId = t.id || t.tableId || '';
        if (!nextMap[tableId]) {
          nextMap = await generateQrForTable(t, nextMap);
        }
      }
      persistQrMap(nextMap);
      onNotify('All table QR codes are ready!');
      onRefresh();
    } catch (err: any) {
      onNotify(err.message || 'Failed to generate all QR codes', true);
    } finally {
      setGeneratingAll(false);
    }
  };

  const handleRevokeQr = async (t: TableQrInfo) => {
    try {
      const tableId = t.id || t.tableId || '';
      await TableQrApiClient.revokeTableQr(restaurantId, tableId, token);
      const nextMap = { ...qrMap };
      delete nextMap[tableId];
      persistQrMap(nextMap);
      onNotify(`Revoked QR code for Table ${t.tableNumber}`);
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
      const nextMap = { ...qrMap };
      delete nextMap[tableId];
      persistQrMap(nextMap);
      onNotify(`Deleted Table ${t.tableNumber}`);
      onRefresh();
    } catch (err: any) {
      onNotify(err.message || 'Failed to delete table', true);
    }
  };

  const handleDownloadPng = (t: TableQrInfo, qr: StoredQr) => {
    const a = document.createElement('a');
    a.href = qr.dataUrl;
    a.download = `${restaurantName.replace(/\s+/g, '_')}_Table_${t.tableNumber}_QR.png`;
    a.click();
  };

  const openPrintWindow = (cards: Array<{ table: TableQrInfo; qr: StoredQr }>) => {
    if (cards.length === 0) {
      onNotify('Generate at least one QR code before printing.', true);
      return;
    }
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) {
      onNotify('Please allow pop-ups to print QR tent cards.', true);
      return;
    }
    const cardsHtml = cards
      .map(
        ({ table, qr }) => `
      <div class="tent-card">
        <div class="brand">YOTERS · SKIP THE QUEUE</div>
        <h2>${restaurantName}</h2>
        <div class="table-pill">TABLE ${table.tableNumber}</div>
        <img src="${qr.dataUrl}" alt="Table ${table.tableNumber} QR" />
        <p class="scan-cta">Scan to view menu &amp; order from your table</p>
        <p class="section">${table.sectionName || 'Main Dining'} · ${table.seatingCapacity} Seats</p>
      </div>`,
      )
      .join('');

    win.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>${restaurantName} — Table QR Tent Cards</title>
          <style>
            * { box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; }
            body { margin: 24px; background: #fff; color: #0f172a; }
            .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 20px; }
            .tent-card {
              border: 2px solid #e2e8f0;
              border-radius: 20px;
              padding: 24px;
              text-align: center;
              page-break-inside: avoid;
            }
            .brand {
              font-size: 10px;
              font-weight: 800;
              letter-spacing: 1.5px;
              color: #ff334b;
              margin-bottom: 6px;
            }
            h2 { margin: 0 0 10px; font-size: 18px; font-weight: 800; }
            .table-pill {
              display: inline-block;
              background: #0f172a;
              color: #fff;
              padding: 4px 14px;
              border-radius: 999px;
              font-size: 12px;
              font-weight: 800;
              margin-bottom: 14px;
            }
            img { width: 200px; height: 200px; display: block; margin: 0 auto 12px; }
            .scan-cta { font-size: 13px; font-weight: 700; margin: 0 0 4px; }
            .section { font-size: 11px; color: #64748b; margin: 0; }
            @media print { body { margin: 10px; } }
          </style>
        </head>
        <body>
          <div class="grid">${cardsHtml}</div>
          <script>window.onload = () => { window.print(); };</script>
        </body>
      </html>
    `);
    win.document.close();
  };

  const handlePrintAll = () => {
    const cards = tables
      .map((t) => {
        const tableId = t.id || t.tableId || '';
        const qr = qrMap[tableId];
        return qr ? { table: t, qr } : null;
      })
      .filter((x): x is { table: TableQrInfo; qr: StoredQr } => x !== null);
    openPrintWindow(cards);
  };

  const occupiedCount = tables.filter((t) => (t.activeOrdersCount || 0) > 0).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Tables &amp; Scannable QR Ordering
          </h1>
          <p className="text-xs text-slate-500">
            Every table has a unique scannable QR code that opens{' '}
            <span className="font-semibold text-slate-700">{restaurantName}</span>{' '}
            directly for that table ·{' '}
            <span className="font-semibold text-amber-700">
              {occupiedCount} occupied
            </span>{' '}
            / {tables.length} total tables
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tables.length > 0 && (
            <>
              <button
                type="button"
                disabled={generatingAll}
                onClick={handleGenerateAllQrs}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#ff334b]" />
                {generatingAll ? 'Generating...' : 'Generate All QRs'}
              </button>
              <button
                type="button"
                onClick={handlePrintAll}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print All Tables
              </button>
            </>
          )}
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#ff334b] hover:bg-[#e0283f] text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Table
          </button>
        </div>
      </div>

      {tables.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
          <QrCode className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-700">
            No tables configured
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Add dining tables to generate unique scannable QR codes.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {tables.map((t) => {
            const tableId = t.id || t.tableId || '';
            const qr = qrMap[tableId];
            const isOccupied = (t.activeOrdersCount || 0) > 0;

            return (
              <div
                key={tableId}
                className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col justify-between gap-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-base font-bold text-slate-900">
                        Table {t.tableNumber}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          isOccupied
                            ? 'bg-amber-100 text-amber-800 border border-amber-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {isOccupied
                          ? `● Occupied (${t.activeOrdersCount} active)`
                          : '○ Available'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {t.sectionName || 'General'} ·{' '}
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3 h-3" /> {t.seatingCapacity} seats
                      </span>
                    </p>
                    {isOccupied && t.activeOrderNumbers && t.activeOrderNumbers.length > 0 && (
                      <p className="text-[10px] font-mono text-amber-700 mt-1">
                        Orders: {t.activeOrderNumbers.map((n) => `#${n}`).join(', ')}
                      </p>
                    )}
                  </div>

                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      t.isActive
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {t.isActive ? 'ACTIVE' : 'INACTIVE'}
                  </span>
                </div>

                {/* Scannable QR Preview */}
                {qr ? (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center gap-3">
                    <img
                      src={qr.dataUrl}
                      alt={`QR Code for Table ${t.tableNumber}`}
                      className="w-24 h-24 rounded-lg border border-slate-200 bg-white p-1 shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="text-[11px] font-bold text-slate-800">
                        Table {t.tableNumber} QR Ready
                      </p>
                      <p className="text-[10px] text-slate-500 truncate">
                        {qr.url}
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        <button
                          type="button"
                          onClick={() => handleDownloadPng(t, qr)}
                          className="px-2 py-1 rounded-md bg-white border border-slate-200 hover:bg-slate-100 text-[10px] font-bold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Download className="w-3 h-3" /> PNG
                        </button>
                        <button
                          type="button"
                          onClick={() => openPrintWindow([{ table: t, qr }])}
                          className="px-2 py-1 rounded-md bg-white border border-slate-200 hover:bg-slate-100 text-[10px] font-bold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Printer className="w-3 h-3" /> Print
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(qr.url);
                            onNotify(`Copied Table ${t.tableNumber} ordering URL`);
                          }}
                          className="px-2 py-1 rounded-md bg-white border border-slate-200 hover:bg-slate-100 text-[10px] font-bold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" /> Copy
                        </button>
                        <a
                          href={qr.url}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2 py-1 rounded-md bg-[#ff334b]/10 text-[#ff334b] hover:bg-[#ff334b]/20 text-[10px] font-bold inline-flex items-center gap-1"
                        >
                          <ExternalLink className="w-3 h-3" /> Test
                        </a>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="bg-slate-50 border border-dashed border-slate-200 rounded-xl p-3 text-center">
                    <p className="text-[11px] text-slate-500">
                      {t.hasActiveToken
                        ? 'Active token exists — click Regenerate QR to render printable image'
                        : 'No QR code generated yet for this table'}
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => handleGenerateQr(t)}
                    className="flex-1 py-1.5 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    {qr ? 'Regenerate QR' : 'Generate QR'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRevokeQr(t)}
                    title="Revoke QR"
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-amber-600 cursor-pointer"
                  >
                    <Ban className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(t)}
                    title="Edit"
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(t)}
                    title="Delete"
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editing ? 'Edit Table' : 'Add Dining Table'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Table Number
              </label>
              <input
                required
                value={form.tableNumber}
                onChange={(e) =>
                  setForm({ ...form, tableNumber: e.target.value })
                }
                placeholder="e.g., T-1"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Seating Capacity
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.seatingCapacity}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      seatingCapacity: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Section
                </label>
                <input
                  value={form.sectionName}
                  onChange={(e) =>
                    setForm({ ...form, sectionName: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#ff334b] text-white text-xs font-semibold"
              >
                Save Table
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
