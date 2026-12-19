import { useState } from 'react';
import { ListMusic, Music2 } from 'lucide-react';

const THEME_STYLES: Record<string, { bg: string; accent: string; ring: string }> = {
  'violet-obsidian': {
    bg: 'from-[#1f1638] via-[#131122] to-[#0a0b10]',
    accent: 'rgba(139, 92, 246, 0.35)',
    ring: 'rgba(167, 139, 250, 0.25)',
  },
  'cobalt-midnight': {
    bg: 'from-[#122042] via-[#0e1529] to-[#090b10]',
    accent: 'rgba(59, 130, 246, 0.35)',
    ring: 'rgba(96, 165, 250, 0.25)',
  },
  'indigo-slate': {
    bg: 'from-[#1c1e42] via-[#111327] to-[#090a10]',
    accent: 'rgba(99, 102, 241, 0.35)',
    ring: 'rgba(129, 140, 248, 0.22)',
  },
  'obsidian-blue': {
    bg: 'from-[#15243b] via-[#121324] to-[#090a0f]',
    accent: 'rgba(79, 70, 229, 0.34)',
    ring: 'rgba(99, 102, 241, 0.22)',
  },
  violet: {
    bg: 'from-[#231942] via-[#131224] to-[#090a0f]',
    accent: 'rgba(124, 58, 237, 0.36)',
    ring: 'rgba(167, 139, 250, 0.24)',
  },
  indigo: {
    bg: 'from-[#1a1f47] via-[#111326] to-[#090a0f]',
    accent: 'rgba(79, 70, 229, 0.34)',
    ring: 'rgba(129, 140, 248, 0.24)',
  },
  cobalt: {
    bg: 'from-[#102544] via-[#0d1629] to-[#090a0f]',
    accent: 'rgba(37, 99, 235, 0.35)',
    ring: 'rgba(96, 165, 250, 0.24)',
  },
  slate: {
    bg: 'from-[#1c2333] via-[#121620] to-[#090b10]',
    accent: 'rgba(100, 116, 139, 0.32)',
    ring: 'rgba(148, 163, 184, 0.22)',
  },
  pearl: {
    bg: 'from-[#262535] via-[#161522] to-[#0a0b10]',
    accent: 'rgba(167, 139, 250, 0.28)',
    ring: 'rgba(226, 232, 240, 0.2)',
  },
};

function pickTheme(theme?: string | null, seedTitle?: string) {
  if (theme && THEME_STYLES[theme]) return THEME_STYLES[theme];
  const keys = Object.keys(THEME_STYLES);
  if (!seedTitle) return THEME_STYLES['violet-obsidian'];
  let sum = 0;
  for (let i = 0; i < seedTitle.length; i++) sum += seedTitle.charCodeAt(i);
  return THEME_STYLES[keys[sum % keys.length]];
}

interface CoverArtProps {
  src: string | null | undefined;
  title: string;
  theme?: string | null;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function CoverArt({
  src,
  title,
  theme,
  className = '',
  size = 'md',
}: CoverArtProps) {
  const [failed, setFailed] = useState(false);
  const style = pickTheme(theme, title);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={`Cover artwork for ${title}`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`object-cover select-none ${className}`}
      />
    );
  }

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br ${style.bg} flex items-center justify-center select-none ${className}`}
      aria-label={`Artwork for ${title}`}
    >
      <svg
        viewBox="0 0 120 120"
        className="absolute inset-0 h-full w-full opacity-90"
        aria-hidden="true"
      >
        <circle cx="92" cy="24" r="46" fill={style.accent} />
        <circle cx="60" cy="60" r="38" fill="none" stroke={style.ring} strokeWidth="0.75" />
        <circle cx="60" cy="60" r="26" fill="none" stroke={style.ring} strokeWidth="0.75" />
        <circle cx="60" cy="60" r="14" fill="none" stroke={style.ring} strokeWidth="0.75" />
      </svg>
      <Music2
        className={`relative z-10 text-white/75 ${
          size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-12 w-12' : 'h-8 w-8'
        }`}
        strokeWidth={1.6}
      />
    </div>
  );
}

interface PlaylistCoverArtProps {
  name: string;
  coverUrl?: string | null;
  previewCovers?: (string | null)[];
  className?: string;
}

export function PlaylistCoverArt({
  name,
  coverUrl,
  previewCovers = [],
  className = '',
}: PlaylistCoverArtProps) {
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});
  const validPreviews = previewCovers.filter(
    (url): url is string => typeof url === 'string' && url.length > 0 && !failedUrls[url],
  );

  if (coverUrl && !failedUrls[coverUrl]) {
    return (
      <img
        src={coverUrl}
        alt={`Playlist cover for ${name}`}
        referrerPolicy="no-referrer"
        onError={() => setFailedUrls((prev) => ({ ...prev, [coverUrl]: true }))}
        className={`object-cover select-none ${className}`}
      />
    );
  }

  if (validPreviews.length >= 4) {
    return (
      <div className={`grid grid-cols-2 grid-rows-2 overflow-hidden bg-[#141720] ${className}`}>
        {validPreviews.slice(0, 4).map((url, idx) => (
          <img
            key={`${url}-${idx}`}
            src={url}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setFailedUrls((prev) => ({ ...prev, [url]: true }))}
            className="h-full w-full object-cover select-none"
          />
        ))}
      </div>
    );
  }

  if (validPreviews.length > 0) {
    const first = validPreviews[0];
    return (
      <img
        src={first}
        alt={`Playlist cover for ${name}`}
        referrerPolicy="no-referrer"
        onError={() => setFailedUrls((prev) => ({ ...prev, [first]: true }))}
        className={`object-cover select-none ${className}`}
      />
    );
  }

  const style = pickTheme(null, name);
  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br ${style.bg} flex items-center justify-center select-none ${className}`}
    >
      <svg
        viewBox="0 0 120 120"
        className="absolute inset-0 h-full w-full opacity-80"
        aria-hidden="true"
      >
        <circle cx="28" cy="96" r="44" fill={style.accent} />
        <line x1="18" y1="30" x2="102" y2="30" stroke={style.ring} strokeWidth="0.75" />
        <line x1="18" y1="48" x2="102" y2="48" stroke={style.ring} strokeWidth="0.75" />
        <line x1="18" y1="66" x2="102" y2="66" stroke={style.ring} strokeWidth="0.75" />
      </svg>
      <ListMusic className="relative z-10 h-9 w-9 text-white/80" strokeWidth={1.6} />
    </div>
  );
}
