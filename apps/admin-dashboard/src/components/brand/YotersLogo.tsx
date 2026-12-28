'use client';

import React from 'react';

interface YotersLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showTagline?: boolean;
  showMascot?: boolean;
  darkTagline?: boolean;
  className?: string;
}

export function YotersLogo({
  size = 'md',
  showTagline = true,
  showMascot = true,
  darkTagline = false,
  className = '',
}: YotersLogoProps) {
  const sizeMap = {
    sm: { icon: 34, title: 'text-base', tagline: 'text-[8px]', gap: 'gap-2.5' },
    md: { icon: 44, title: 'text-xl', tagline: 'text-[9px]', gap: 'gap-3' },
    lg: { icon: 72, title: 'text-3xl', tagline: 'text-[10px]', gap: 'gap-3.5' },
    xl: { icon: 88, title: 'text-4xl', tagline: 'text-xs', gap: 'gap-4' },
  };

  const currentSize = sizeMap[size];

  return (
    <div className={`inline-flex items-center ${currentSize.gap} ${className}`}>
      {showMascot && (
        <img
          src="/yoters-logo.png"
          alt="Yoters — Skip the Queue"
          width={currentSize.icon}
          height={currentSize.icon}
          style={{ width: currentSize.icon, height: currentSize.icon }}
          className="rounded-xl object-contain shrink-0 shadow-sm"
        />
      )}

      <div className="flex flex-col select-none">
        <span
          className={`font-serif font-extrabold tracking-tight ${currentSize.title} text-[#ff334b] leading-none`}
          style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
        >
          Yoters
        </span>
        {showTagline && (
          <span
            className={`font-sans font-bold tracking-[0.22em] ${
              darkTagline ? 'text-slate-600' : 'text-slate-300'
            } ${currentSize.tagline} uppercase mt-1 leading-none`}
          >
            SKIP THE QUEUE
          </span>
        )}
      </div>
    </div>
  );
}
