'use client';

import React from 'react';
import { RestaurantSettlementRecord } from '@/lib/api';
import { Landmark } from 'lucide-react';

interface SettlementsViewProps {
  settlements: RestaurantSettlementRecord[];
}

const fmt = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

export function SettlementsView({ settlements }: SettlementsViewProps) {
  const totalPaid = settlements
    .filter((s) => s.status === 'DISBURSED')
    .reduce((acc, s) => acc + s.netPayoutPaise, 0);
  const totalPending = settlements
    .filter((s) => s.status === 'DRAFT' || s.status === 'APPROVED')
    .reduce((acc, s) => acc + s.netPayoutPaise, 0);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Payouts & Settlements</h1>
        <p className="text-xs text-slate-500">Track net payouts, platform commission, and disbursement references</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <p className="text-xs text-slate-500">Total Disbursed</p>
          <p className="text-2xl font-bold text-emerald-600 mt-1">{fmt(totalPaid)}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <p className="text-xs text-slate-500">Pending Payouts</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{fmt(totalPending)}</p>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        {settlements.length === 0 ? (
          <div className="p-12 text-center">
            <Landmark className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-700">No settlement batches yet</p>
          </div>
        ) : (
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Period</th>
                <th className="px-4 py-3 text-right">Gross</th>
                <th className="px-4 py-3 text-right">Commission</th>
                <th className="px-4 py-3 text-right">Net Payout</th>
                <th className="px-4 py-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {settlements.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3 font-mono font-semibold text-slate-900">{s.settlementReference}</td>
                  <td className="px-4 py-3 text-slate-500">
                    {new Date(s.periodStart).toLocaleDateString()} – {new Date(s.periodEnd).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3 text-right font-mono">{fmt(s.grossOrderValuePaise)}</td>
                  <td className="px-4 py-3 text-right font-mono text-slate-500">{fmt(s.platformCommissionPaise)}</td>
                  <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">{fmt(s.netPayoutPaise)}</td>
                  <td className="px-4 py-3 text-center">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                      {s.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
