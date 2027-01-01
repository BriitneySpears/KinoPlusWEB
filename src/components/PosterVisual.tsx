import {useState} from 'react';
import {Film} from 'lucide-react';
import type {MovieItem} from '../data/catalog';

interface PosterVisualProps {
  movie: MovieItem;
  className?: string;
}

export function PosterVisual({movie, className = ''}: PosterVisualProps) {
  const [imgError, setImgError] = useState(false);

  if (movie.posterUrl && !imgError) {
    return (
      <img
        src={movie.posterUrl}
        alt={`Постер: ${movie.title}`}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`h-full w-full object-cover ${className}`}
      />
    );
  }

  const theme = movie.posterTheme ?? {
    from: '#242424',
    via: '#1A1A1A',
    to: '#0F0F0F',
    accent: '#FFE01B',
    motif: 'aperture' as const,
    code: '01',
  };

  return (
    <div
      className={`relative flex h-full w-full flex-col justify-between overflow-hidden p-5 ${className}`}
      style={{
        background: `linear-gradient(155deg, ${theme.from} 0%, ${theme.via} 48%, ${theme.to} 100%)`,
      }}
      role="img"
      aria-label={`Постер: ${movie.title}`}
    >
      {/* Minimal geometric cinema artwork motif */}
      <svg
        viewBox="0 0 240 320"
        fill="none"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-90"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        {theme.motif === 'aperture' && (
          <>
            <circle cx="120" cy="145" r="76" stroke={theme.accent} strokeWidth="2" strokeOpacity="0.45" />
            <circle cx="120" cy="145" r="46" stroke={theme.accent} strokeWidth="1.5" strokeOpacity="0.3" />
            <circle cx="120" cy="145" r="14" fill={theme.accent} fillOpacity="0.85" />
            <line x1="120" y1="30" x2="120" y2="260" stroke={theme.accent} strokeOpacity="0.14" />
          </>
        )}
        {theme.motif === 'horizon' && (
          <>
            <circle cx="120" cy="150" r="56" fill={theme.accent} fillOpacity="0.22" />
            <line x1="16" y1="172" x2="224" y2="172" stroke={theme.accent} strokeWidth="2" strokeOpacity="0.7" />
            <line x1="36" y1="194" x2="204" y2="194" stroke="white" strokeOpacity="0.18" />
            <line x1="56" y1="212" x2="184" y2="212" stroke="white" strokeOpacity="0.1" />
          </>
        )}
        {theme.motif === 'grid' && (
          <>
            <rect x="34" y="54" width="172" height="172" rx="18" stroke={theme.accent} strokeOpacity="0.32" strokeWidth="1.5" />
            <line x1="34" y1="112" x2="206" y2="112" stroke={theme.accent} strokeOpacity="0.3" />
            <line x1="34" y1="168" x2="206" y2="168" stroke={theme.accent} strokeOpacity="0.3" />
            <line x1="92" y1="54" x2="92" y2="226" stroke={theme.accent} strokeOpacity="0.3" />
            <circle cx="148" cy="140" r="16" fill={theme.accent} fillOpacity="0.85" />
          </>
        )}
        {theme.motif === 'arch' && (
          <>
            <path d="M56 238V130a64 64 0 0 1 128 0v108" stroke={theme.accent} strokeWidth="2" strokeOpacity="0.48" />
            <path d="M84 238V134a36 36 0 0 1 72 0v104" stroke={theme.accent} strokeWidth="1.5" strokeOpacity="0.28" />
            <rect x="112" y="128" width="16" height="16" rx="4" fill={theme.accent} fillOpacity="0.85" />
          </>
        )}
        {theme.motif === 'wave' && (
          <>
            <path d="M-10 140 Q 60 95, 120 140 T 250 140" stroke={theme.accent} strokeWidth="2.5" strokeOpacity="0.65" fill="none" />
            <path d="M-10 172 Q 60 127, 120 172 T 250 172" stroke="white" strokeWidth="1.5" strokeOpacity="0.22" fill="none" />
            <path d="M-10 204 Q 60 159, 120 204 T 250 204" stroke="white" strokeWidth="1.5" strokeOpacity="0.12" fill="none" />
          </>
        )}
      </svg>

      <div className="relative z-10 flex items-center justify-between text-xs text-white/60">
        <span className="font-display tabular-nums">{movie.year}</span>
        <Film className="h-3.5 w-3.5 text-white/45" aria-hidden="true" />
      </div>

      <div className="relative z-10">
        <p className="font-display text-lg font-bold leading-tight tracking-tight text-white">
          {movie.title}
        </p>
        <p className="mt-1 text-xs text-white/65">{movie.genreLabel}</p>
      </div>
    </div>
  );
}
