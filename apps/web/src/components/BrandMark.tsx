export function BrandMark({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect x="2" y="2" width="32" height="32" rx="9" fill="#11181C" />
      <path
        d="M11 18C11 14.134 14.134 11 18 11C20.21 11 22.18 12.024 23.464 13.625"
        stroke="#F3F4F0"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M25 18C25 21.866 21.866 25 18 25C15.79 25 13.82 23.976 12.536 22.375"
        stroke="#22C55E"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="18" cy="18" r="2.75" fill="#F59E0B" />
    </svg>
  );
}
