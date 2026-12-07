export function BrandMark({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect x="2" y="2" width="32" height="32" rx="9" fill="#0F172A" />
      <rect x="2" y="2" width="32" height="32" rx="9" stroke="#2563EB" strokeOpacity="0.45" strokeWidth="1.5" />
      <path
        d="M11.5 18C11.5 14.41 14.41 11.5 18 11.5C20.1 11.5 21.97 12.49 23.16 14.03"
        stroke="#FFFFFF"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M24.5 18C24.5 21.59 21.59 24.5 18 24.5C15.9 24.5 14.03 23.51 12.84 21.97"
        stroke="#3B82F6"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <circle cx="18" cy="18" r="2.8" fill="#10B981" />
    </svg>
  );
}
