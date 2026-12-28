'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AlertTriangle, ArrowLeft, Loader2, QrCode } from 'lucide-react';
import { API_BASE, QrEditorialOrdering } from '@/components/QrEditorialOrdering';

interface ValidatedQrInfo {
  valid: boolean;
  restaurantId: string;
  restaurantName: string;
  tableId: string;
  tableNumber: string;
  seatingCapacity?: number;
}

function DiningQrResolver() {
  const searchParams = useSearchParams();
  const qrKey =
    searchParams.get('token') ||
    searchParams.get('qr_key') ||
    searchParams.get('t') ||
    '';

  const [resolved, setResolved] = useState<ValidatedQrInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    if (!qrKey.trim()) {
      setError('No table QR token was provided in the link.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    fetch(`${API_BASE}/qr/validate?token=${encodeURIComponent(qrKey.trim())}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json?.message || 'This table QR code is invalid or expired.');
        }
        return (json?.data || json) as ValidatedQrInfo;
      })
      .then((data) => {
        if (!active) return;
        if (!data?.valid || !data?.restaurantId || !data?.tableId) {
          throw new Error('Could not verify this table QR session.');
        }
        setResolved(data);
      })
      .catch((err: any) => {
        if (active) setError(err?.message || 'Invalid QR token.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [qrKey]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="w-12 h-12 rounded-full bg-white border border-[#E5DFD5] flex items-center justify-center shadow-sm">
            <Loader2 className="w-5 h-5 animate-spin text-[#141413]" />
          </div>
          <p className="font-editorial text-xl text-[#141413]">Verifying Table QR...</p>
          <p className="text-xs text-[#787166]">Connecting you to the restaurant kitchen</p>
        </div>
      </div>
    );
  }

  if (error || !resolved) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6">
        <div className="max-w-sm w-full bg-white rounded-3xl border border-[#EAE5DC] p-8 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-full bg-rose-50 text-[#FF334B] flex items-center justify-center mx-auto">
            {qrKey ? <AlertTriangle className="w-6 h-6" /> : <QrCode className="w-6 h-6" />}
          </div>
          <h1 className="font-editorial text-2xl text-[#141413]">Table QR Expired or Invalid</h1>
          <p className="text-xs text-[#6F6A62] leading-relaxed">
            {error || 'Please scan the QR code on your restaurant table again, or ask your server.'}
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#141413] text-white text-xs font-semibold"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Explore Restaurants
          </Link>
        </div>
      </div>
    );
  }

  return (
    <QrEditorialOrdering
      restaurantSlugOrId={resolved.restaurantId}
      tableId={resolved.tableId}
      tableNo={resolved.tableNumber}
      qrToken={qrKey.trim()}
      seatingCapacity={resolved.seatingCapacity}
    />
  );
}

export default function DiningQrPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-[#141413]" />
        </div>
      }
    >
      <DiningQrResolver />
    </Suspense>
  );
}
