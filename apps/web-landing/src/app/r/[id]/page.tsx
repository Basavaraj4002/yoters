'use client';

import React, { Suspense } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { QrEditorialOrdering } from '@/components/QrEditorialOrdering';

function RestaurantMenuOrderContent() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();

  return (
    <QrEditorialOrdering
      restaurantSlugOrId={params?.id || ''}
      tableId={searchParams.get('table') || ''}
      tableNo={searchParams.get('tableNo') || ''}
      qrToken={searchParams.get('token') || ''}
    />
  );
}

export default function RestaurantMenuOrderPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-[#141413]" />
        </div>
      }
    >
      <RestaurantMenuOrderContent />
    </Suspense>
  );
}
