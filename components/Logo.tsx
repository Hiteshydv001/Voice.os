import React from 'react';

/** Brand name in one place so a future rename is a one-line change. */
export const BRAND = 'Voice.os';

export const LogoMark: React.FC<{ className?: string }> = ({ className = 'h-6 w-6' }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <rect width="32" height="32" rx="9" fill="#171717" />
    <path d="M9 13v6M13 10v12M17 8v16M21 11v10M25 14v4" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);

export const Logo: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span className={`inline-flex items-center gap-2 font-medium tracking-tight text-[15px] ${className}`}>
    <LogoMark />
    {BRAND}
  </span>
);
