import React from 'react';

/**
 * Original CampusRide institutional mark:
 * A clean geometric crest combining a bus front silhouette & transit arch with
 * Playfair Display editorial wordmark. No gradients, no AI sparkles.
 */
export function BrandLogo({ variant = 'dark', showTagline = false, compact = false }) {
  const isLightText = variant === 'light';
  const markBg = isLightText ? '#FFFDF8' : '#344638';
  const markFg = isLightText ? '#344638' : '#FFFDF8';
  const accent = '#B59A61';
  const textColor = isLightText ? 'text-[#FFFDF8]' : 'text-[#252923]';
  const subColor = isLightText ? 'text-[#DEDCD3]' : 'text-[#777C75]';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={compact ? 32 : 36}
        height={compact ? 32 : 36}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Crest rectangle */}
        <rect width="36" height="36" rx="7" fill={markBg} />
        {/* Brass institutional rule at top */}
        <rect x="7" y="6" width="22" height="1.5" rx="0.75" fill={accent} />
        {/* Minimalist bus cabin silhouette */}
        <path
          d="M10.5 11.5C10.5 10.6716 11.1716 10 12 10H24C24.8284 10 25.5 10.6716 25.5 11.5V22.5C25.5 23.3284 24.8284 24 24 24H12C11.1716 24 10.5 23.3284 10.5 22.5V11.5Z"
          stroke={markFg}
          strokeWidth="1.75"
        />
        {/* Windshield divider */}
        <path d="M10.5 18H25.5" stroke={markFg} strokeWidth="1.5" />
        <path d="M18 10V18" stroke={markFg} strokeWidth="1.25" opacity="0.65" />
        {/* Headlamps */}
        <circle cx="13.75" cy="21" r="1.25" fill={accent} />
        <circle cx="22.25" cy="21" r="1.25" fill={accent} />
        {/* Road tracks / wheels */}
        <path d="M13 24V26.2" stroke={markFg} strokeWidth="1.75" strokeLinecap="round" />
        <path d="M23 24V26.2" stroke={markFg} strokeWidth="1.75" strokeLinecap="round" />
        {/* Subtle transit baseline */}
        <path d="M7.5 29H28.5" stroke={accent} strokeWidth="1.5" strokeLinecap="round" />
      </svg>

      <div className="leading-none">
        <div
          className={`font-serif font-semibold tracking-tight ${compact ? 'text-[17px]' : 'text-[20px]'} ${textColor}`}
        >
          Campus<span className={isLightText ? 'text-[#E5D5AE]' : 'text-[#344638]'}>Ride</span>
        </div>
        {showTagline && (
          <div className={`text-[11px] mt-1 tracking-wide ${subColor}`}>
            Moving your campus, intelligently.
          </div>
        )}
      </div>
    </div>
  );
}
