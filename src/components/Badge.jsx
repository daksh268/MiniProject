import React from 'react';

const STYLES = {
  active: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  approved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  confirmed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  present: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  verified: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  completed: 'bg-brand-50 text-brand-800 border-brand-200',
  upcoming: 'bg-sky-50 text-sky-800 border-sky-200',
  registered: 'bg-sky-50 text-sky-800 border-sky-200',
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  paused: 'bg-amber-50 text-amber-800 border-amber-200',
  submitted: 'bg-amber-50 text-amber-800 border-amber-200',
  closed: 'bg-slate-100 text-slate-700 border-slate-200',
  none: 'bg-slate-100 text-slate-600 border-slate-200',
  excused: 'bg-slate-100 text-slate-700 border-slate-200',
  rejected: 'bg-rose-50 text-rose-800 border-rose-200',
  absent: 'bg-rose-50 text-rose-800 border-rose-200',
  cancelled: 'bg-rose-50 text-rose-800 border-rose-200',
  suspended: 'bg-rose-50 text-rose-800 border-rose-200',
  admin: 'bg-brand-700 text-white border-brand-700',
  staff: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  donor: 'bg-warm-50 text-warm-700 border-warm-200',
  volunteer: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  manual: 'bg-sky-50 text-sky-800 border-sky-200',
  scheduled: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  startup: 'bg-slate-100 text-slate-700 border-slate-200',
};

export default function Badge({ status, children, className = '' }) {
  const key = String(status || '').toLowerCase();
  const style = STYLES[key] || 'bg-slate-100 text-slate-700 border-slate-200';
  const label = children ?? (status ? String(status).replace(/_/g, ' ') : '—');
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize tracking-wide whitespace-nowrap ${style} ${className}`}
    >
      {label}
    </span>
  );
}
