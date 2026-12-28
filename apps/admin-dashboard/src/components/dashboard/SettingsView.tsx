'use client';

import React, { useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { AdminApiClient } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export function SettingsView() {
  const { token } = useAuth();
  const [activeTab, setActiveTab] = useState<'general' | 'commission' | 'content' | 'security'>('commission');
  const [platformName, setPlatformName] = useState('Yoters');
  const [platformTagline, setPlatformTagline] = useState('Skip the Queue');
  const [supportEmail, setSupportEmail] = useState('support@yoters.site');
  const [contactPhone, setContactPhone] = useState('');
  const [saved, setSaved] = useState(false);

  const [feeForm, setFeeForm] = useState({
    platformFeeRupees: '0',
    gstPercent: '0',
    defaultDeliveryFeeRupees: '0',
    overrideDeliveryFee: false,
    defaultCommissionPercent: '10',
  });
  const [loadingFees, setLoadingFees] = useState(false);
  const [savingFees, setSavingFees] = useState(false);
  const [feeError, setFeeError] = useState<string | null>(null);

  useEffect(() => {
    if (!token || activeTab !== 'commission') return;
    setLoadingFees(true);
    setFeeError(null);
    AdminApiClient.fetchPlatformFees(token)
      .then((cfg) => {
        setFeeForm({
          platformFeeRupees: ((cfg.platformFeePaise || 0) / 100).toString(),
          gstPercent: ((cfg.gstRateBps || 0) / 100).toString(),
          defaultDeliveryFeeRupees: ((cfg.defaultDeliveryFeePaise || 0) / 100).toString(),
          overrideDeliveryFee: Boolean(cfg.overrideDeliveryFee),
          defaultCommissionPercent: (cfg.defaultCommissionPercent ?? 10).toString(),
        });
      })
      .catch((err: any) => setFeeError(err?.message || 'Failed to load platform fees'))
      .finally(() => setLoadingFees(false));
  }, [token, activeTab]);

  const handleSaveGeneral = (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  const handleSaveFees = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSavingFees(true);
    setFeeError(null);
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
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err: any) {
      setFeeError(err?.message || 'Failed to save platform fees');
    } finally {
      setSavingFees(false);
    }
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Settings</h1>
        <p className="text-xs text-slate-500 mt-0.5">Manage platform fees, commission rates, and configuration.</p>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
        {[
          { id: 'commission', label: 'Platform Fees & Commission' },
          { id: 'general', label: 'General' },
          { id: 'content', label: 'App Content' },
          { id: 'security', label: 'Security' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-[#ff334b] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'commission' ? (
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
          {feeError && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {feeError}
            </div>
          )}
          {loadingFees ? (
            <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-[#ff334b]" />
              Loading live platform fees...
            </div>
          ) : (
            <form onSubmit={handleSaveFees} className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Customer Platform Fee (₹ per order)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={feeForm.platformFeeRupees}
                    onChange={(e) => setFeeForm({ ...feeForm, platformFeeRupees: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#ff334b]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    GST / Tax Rate (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="50"
                    step="0.1"
                    value={feeForm.gstPercent}
                    onChange={(e) => setFeeForm({ ...feeForm, gstPercent: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#ff334b]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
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
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#ff334b]"
                  />
                  <label className="mt-2 inline-flex items-center gap-2 text-[11px] font-medium text-slate-600 cursor-pointer">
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
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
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
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#ff334b]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                {saved ? (
                  <span className="inline-flex items-center gap-1.5 text-xs text-emerald-600 font-semibold">
                    <Check className="w-4 h-4" /> Platform fees updated live!
                  </span>
                ) : (
                  <span className="text-xs text-slate-400">Applies immediately to Cart, Checkout &amp; Bill Split-up</span>
                )}

                <button
                  type="submit"
                  disabled={savingFees}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#ff334b] hover:bg-[#e0283f] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                >
                  {savingFees && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Save Platform Fees
                </button>
              </div>
            </form>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
          <form onSubmit={handleSaveGeneral} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Platform Name
                </label>
                <input
                  type="text"
                  value={platformName}
                  onChange={(e) => setPlatformName(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#ff334b]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Platform Tagline
                </label>
                <input
                  type="text"
                  value={platformTagline}
                  onChange={(e) => setPlatformTagline(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#ff334b]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Support Email
                </label>
                <input
                  type="email"
                  value={supportEmail}
                  onChange={(e) => setSupportEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#ff334b]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Contact Phone
                </label>
                <input
                  type="text"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-[#ff334b]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-slate-100">
              {saved ? (
                <span className="inline-flex items-center gap-1.5 text-xs text-emerald-600 font-semibold">
                  <Check className="w-4 h-4" /> Changes saved successfully!
                </span>
              ) : (
                <span className="text-xs text-slate-400">Yoters Core Ecosystem v1.0.0</span>
              )}

              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-[#ff334b] hover:bg-[#e0283f] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
