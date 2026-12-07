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
    <div className="flex flex-col justify-between gap-4 border-b border-[#e1e3dc] pb-5 sm:flex-row sm:items-end">
      <div>
        {eyebrow && (
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#15803d]">
            {eyebrow}
          </p>
        )}
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#11181c] sm:text-[1.75rem]">
          {title}
        </h1>
        {description && (
          <p className="mt-1 max-w-2xl text-sm text-[#434e54]">{description}</p>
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
  tone?: 'neutral' | 'emerald' | 'amber' | 'red' | 'carbon';
}) {
  const styles: Record<string, string> = {
    neutral: 'bg-[#eaece6] text-[#434e54] border-[#d6d9d0]',
    emerald: 'bg-[#ecfdf3] text-[#15803d] border-[#bbf7d0]',
    amber: 'bg-[#fef3c7] text-[#b45309] border-[#fde68a]',
    red: 'bg-red-50 text-red-700 border-red-200',
    carbon: 'bg-[#11181c] text-white border-[#11181c]',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${styles[tone]}`}
    >
      {label}
    </span>
  );
}
