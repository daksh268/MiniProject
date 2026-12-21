import React from 'react';

export default function BrandLogo({ light = false, size = 'md' }) {
  const dim = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-11 w-11' : 'h-9 w-9';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className={`${dim} relative flex items-center justify-center rounded-xl ${
          light ? 'bg-white/15 ring-1 ring-white/25' : 'bg-brand-700 shadow-sm'
        }`}
      >
        <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none" aria-hidden="true">
          <path
            d="M4 21.5C7.2 14.5 11.4 11 16 11C20.6 11 24.8 14.5 28 21.5"
            stroke="#F4CEAA"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M8.5 22C10.8 17.5 13.3 15.5 16 15.5C18.7 15.5 21.2 17.5 23.5 22"
            stroke="#FFFFFF"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="16" cy="7.5" r="2.6" fill="#F4CEAA" />
        </svg>
      </div>
      <div className="leading-tight">
        <span
          className={`block font-display font-semibold tracking-tight ${textSize} ${
            light ? 'text-white' : 'text-brand-900'
          }`}
        >
          VTS NGO
        </span>
        {size !== 'sm' && (
          <span
            className={`block text-[10px] font-medium uppercase tracking-[0.16em] ${
              light ? 'text-brand-100' : 'text-muted'
            }`}
          >
            Management Portal
          </span>
        )}
      </div>
    </div>
  );
}
