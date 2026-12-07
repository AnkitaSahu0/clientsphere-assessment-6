export function BrandMark({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect x="2" y="2" width="28" height="28" rx="7" fill="#0F4C5C" />
      <circle cx="13" cy="16" r="5.5" stroke="#F7F6F2" strokeWidth="2.2" />
      <circle cx="20.5" cy="12.5" r="3" fill="#E07A2F" />
      <path
        d="M17.5 19.5C19.5 18.2 22 18.6 23.5 20.5"
        stroke="#F7F6F2"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}
