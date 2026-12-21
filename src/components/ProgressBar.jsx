import React from 'react';
import { percent } from '../lib/format.js';

export default function ProgressBar({ value, max, color = 'brand', height = 'h-2.5' }) {
  const pct = percent(value, max);
  const fill =
    color === 'warm'
      ? 'bg-gradient-to-r from-warm-500 to-amber-500'
      : color === 'emerald'
      ? 'bg-gradient-to-r from-emerald-600 to-teal-500'
      : 'bg-gradient-to-r from-brand-700 to-brand-500';

  return (
    <div
      className={`w-full overflow-hidden rounded-full bg-stone-200/80 ${height}`}
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={`${height} rounded-full transition-all duration-700 ease-out ${fill}`}
        style={{ width: `${Math.max(pct, Number(value) > 0 ? 3 : 0)}%` }}
      />
    </div>
  );
}
