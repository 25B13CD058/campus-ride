import React from 'react';

/**
 * Official Aditya University logo lockup sourced directly from
 * https://maya.adityauniversity.in/assets/images/logo/logo-dark.png
 * Stored locally under /aditya-logo-dark.png so it renders reliably offline too.
 */
export function AdityaLogoPlaceholder({ variant = 'dark', compact = false, className = '' }) {
  const isLight = variant === 'light';
  return (
    <div
      className={`inline-flex items-center rounded-[6px] border ${
        isLight
          ? 'bg-[#FFFDF8] border-[#DFD2B0] px-3 py-2 shadow-[0_1px_3px_rgba(0,0,0,0.12)]'
          : 'bg-[#FFFDF8] border-[#DEDCD3] px-2.5 py-1.5'
      } ${className}`}
    >
      <img
        src="/aditya-logo-dark.png"
        alt="Aditya University official logo"
        className={`block object-contain select-none ${
          compact ? 'h-6 w-auto max-w-[140px]' : isLight ? 'h-10 w-auto max-w-[200px]' : 'h-8 w-auto max-w-[175px]'
        }`}
      />
    </div>
  );
}
