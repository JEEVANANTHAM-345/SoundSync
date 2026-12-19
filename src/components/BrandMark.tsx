interface BrandMarkProps {
  compact?: boolean;
  onClick?: () => void;
}

export function BrandMark({ compact = false, onClick }: BrandMarkProps) {
  const content = (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <svg
        width="28"
        height="28"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="28" height="28" rx="8" fill="url(#soundsync-brand-grad)" />
        <rect x="6.5" y="11" width="2.4" height="6" rx="1.2" fill="white" fillOpacity="0.88" />
        <rect x="10.7" y="7" width="2.4" height="14" rx="1.2" fill="white" />
        <rect x="14.9" y="9.5" width="2.4" height="9" rx="1.2" fill="white" fillOpacity="0.92" />
        <rect x="19.1" y="12" width="2.4" height="4" rx="1.2" fill="white" fillOpacity="0.8" />
        <defs>
          <linearGradient
            id="soundsync-brand-grad"
            x1="0"
            y1="0"
            x2="28"
            y2="28"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#7C3AED" />
            <stop offset="0.55" stopColor="#4F46E5" />
            <stop offset="1" stopColor="#2563EB" />
          </linearGradient>
        </defs>
      </svg>
      {!compact && (
        <span className="font-display text-[17px] font-bold tracking-tight text-white">
          SoundSync
        </span>
      )}
    </span>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500/70 transition-opacity hover:opacity-90"
        aria-label="SoundSync home"
      >
        {content}
      </button>
    );
  }

  return content;
}
