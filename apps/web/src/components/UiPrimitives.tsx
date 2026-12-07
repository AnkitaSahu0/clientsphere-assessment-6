import React from 'react';

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col justify-between gap-4 border-b border-[#e2e8f0] pb-5 sm:flex-row sm:items-end">
      <div>
        {eyebrow && (
          <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#2563eb]">
            {eyebrow}
          </p>
        )}
        <h1 className="font-display mt-1 text-2xl font-bold tracking-tight text-[#0f172a] sm:text-3xl">
          {title}
        </h1>
        {description && (
          <p className="mt-1 max-w-2xl text-sm text-[#475569]">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
}

export function StatusPill({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'neutral' | 'cobalt' | 'emerald' | 'amber' | 'red' | 'obsidian';
}) {
  const styles: Record<string, string> = {
    neutral: 'bg-slate-100 text-slate-700 border-slate-200',
    cobalt: 'bg-blue-50 text-blue-700 border-blue-200',
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    amber: 'bg-amber-50 text-amber-800 border-amber-200',
    red: 'bg-red-50 text-red-700 border-red-200',
    obsidian: 'bg-[#0f172a] text-white border-[#0f172a]',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold capitalize ${styles[tone]}`}
    >
      {label}
    </span>
  );
}
