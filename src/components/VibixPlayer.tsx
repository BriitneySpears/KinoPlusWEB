import {useEffect, useRef, useState} from 'react';
import {AlertCircle, Loader2, RefreshCw} from 'lucide-react';
import {
  resolveVibixPlayer,
  sanitizeHttpUrl,
  type AltPlayerData,
} from '../lib/kinoApi';

declare global {
  interface Window {
    RendexSDK?: {init?: () => void};
    rendexSDK?: {init?: () => void};
  }
}

const SDK_PRIMARY_URL = 'https://graphicslab.io/sdk/v2/rendex-sdk.min.js';
const SDK_FALLBACK_URL = 'https://alt.graphicslab.io/sdk/v2/rendex-sdk.min.js';

let sdkLoadPromise: Promise<boolean> | null = null;

function loadScriptOnce(src: string): Promise<boolean> {
  return new Promise((resolve) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      if (window.RendexSDK || window.rendexSDK) {
        resolve(true);
        return;
      }
      existing.addEventListener('load', () => resolve(true), {once: true});
      existing.addEventListener('error', () => resolve(false), {once: true});
      window.setTimeout(() => resolve(Boolean(window.RendexSDK || window.rendexSDK)), 4500);
      return;
    }

    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.referrerPolicy = 'strict-origin-when-cross-origin';
    const timer = window.setTimeout(() => {
      resolve(Boolean(window.RendexSDK || window.rendexSDK));
    }, 6500);

    script.addEventListener('load', () => {
      window.clearTimeout(timer);
      resolve(true);
    });
    script.addEventListener('error', () => {
      window.clearTimeout(timer);
      resolve(false);
    });

    document.head.appendChild(script);
  });
}

function ensureRendexSdk(forceReload = false): Promise<boolean> {
  if (window.RendexSDK?.init || window.rendexSDK?.init) {
    return Promise.resolve(true);
  }
  if (sdkLoadPromise && !forceReload) {
    return sdkLoadPromise;
  }
  sdkLoadPromise = (async () => {
    const primaryOk = await loadScriptOnce(SDK_PRIMARY_URL);
    if (primaryOk && (window.RendexSDK?.init || window.rendexSDK?.init)) {
      return true;
    }
    const fallbackOk = await loadScriptOnce(SDK_FALLBACK_URL);
    return fallbackOk && Boolean(window.RendexSDK?.init || window.rendexSDK?.init);
  })();
  return sdkLoadPromise;
}

interface VibixPlayerProps {
  altPlayer: AltPlayerData | null;
  kpId: string | null;
  imdbId: string | null;
  mediaType: 'movie' | 'tv';
  season?: number;
  episode?: number;
  posterUrl?: string | null;
  title: string;
  onFallbackToPlayer1?: () => void;
  onNotFound?: () => void;
}

type PlayerStatus = 'loading' | 'ready' | 'iframe' | 'not_found' | 'blocked';

export function VibixPlayer({
  altPlayer,
  kpId,
  imdbId,
  mediaType,
  season,
  episode,
  posterUrl,
  title,
  onFallbackToPlayer1,
  onNotFound,
}: VibixPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onNotFoundRef = useRef(onNotFound);
  onNotFoundRef.current = onNotFound;
  const [status, setStatus] = useState<PlayerStatus>('loading');
  const [resolvedPlayer, setResolvedPlayer] = useState<AltPlayerData | null>(altPlayer);
  const [iframeSrc, setIframeSrc] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  useEffect(() => {
    setResolvedPlayer(altPlayer);
  }, [altPlayer]);

  useEffect(() => {
    let cancelled = false;
    let checkTimer: number | null = null;

    const mount = async () => {
      setStatus('loading');
      setIframeSrc(null);

      let player = resolvedPlayer;
      const extract = (p: AltPlayerData | null) => {
        const pubId = String(p?.publisher_id ?? '').replace(/\D+/g, '');
        const dt = String(p?.embed_type || p?.data_type || '').trim();
        const di = String(p?.embed_id || p?.data_id || '').trim();
        const url = sanitizeHttpUrl(p?.iframe_url);
        return {pubId, dt, di, url};
      };

      let parsed = extract(player);

      // Resolve via /api/kino/ext/resolve if neither <ins> nor iframeUrl is present yet
      if ((!parsed.pubId || !parsed.dt || !parsed.di) && !parsed.url) {
        if (!kpId && !imdbId) {
          if (!cancelled) {
            setStatus('not_found');
            onNotFoundRef.current?.();
          }
          return;
        }
        try {
          const res = await resolveVibixPlayer(kpId, imdbId);
          if (cancelled) return;
          if (res.found && res.altPlayer) {
            player = res.altPlayer;
            setResolvedPlayer(res.altPlayer);
            parsed = extract(res.altPlayer);
          } else {
            setStatus('not_found');
            onNotFoundRef.current?.();
            return;
          }
        } catch {
          if (!cancelled) setStatus('blocked');
          return;
        }
      }

      if (parsed.pubId && parsed.dt && parsed.di) {
        const host = containerRef.current;
        if (!host) return;

        // Safely clear and build <ins> via DOM API (no raw innerHTML)
        while (host.firstChild) {
          host.removeChild(host.firstChild);
        }

        const ins = document.createElement('ins');
        ins.setAttribute('data-publisher-id', parsed.pubId);
        ins.setAttribute('data-type', parsed.dt);
        ins.setAttribute('data-id', parsed.di);
        ins.setAttribute('data-design', '5');
        ins.setAttribute('data-width', '100%');
        ins.setAttribute('data-height', '100%');

        if (mediaType === 'tv' && season && season > 0) {
          ins.setAttribute('data-season', String(season));
        }
        if (mediaType === 'tv' && episode && episode > 0) {
          ins.setAttribute('data-episodes', String(episode));
        }
        const safePoster = sanitizeHttpUrl(posterUrl);
        if (safePoster) {
          ins.setAttribute('data-poster', safePoster);
        }

        host.appendChild(ins);

        const loaded = await ensureRendexSdk(retryToken > 0);
        if (cancelled) return;

        if (!loaded) {
          setStatus('blocked');
          return;
        }

        try {
          const sdk = window.RendexSDK || window.rendexSDK;
          if (typeof sdk?.init === 'function') {
            sdk.init();
          } else {
            setStatus('blocked');
            return;
          }
        } catch {
          setStatus('blocked');
          return;
        }

        setStatus('ready');

        // Verify the SDK actually injected content/iframe (ad blocker detection)
        checkTimer = window.setTimeout(() => {
          if (cancelled) return;
          const mountedHost = containerRef.current;
          const hasIframe = mountedHost?.querySelector('iframe');
          const hasChildren = mountedHost?.querySelector('ins')?.childElementCount ?? 0;
          if (!hasIframe && hasChildren === 0) {
            setStatus('blocked');
          }
        }, 7000);
        return;
      }

      if (parsed.url) {
        setIframeSrc(parsed.url);
        setStatus('iframe');
        return;
      }

      setStatus('not_found');
    };

    void mount();

    return () => {
      cancelled = true;
      if (checkTimer !== null) window.clearTimeout(checkTimer);
    };
  }, [resolvedPlayer, kpId, imdbId, mediaType, season, episode, posterUrl, retryToken]);

  const handleRetry = () => {
    sdkLoadPromise = null;
    setRetryToken((n) => n + 1);
  };

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-[22px] border border-white/[0.08] bg-[#080808]">
      {/* SDK <ins> mount target */}
      <div
        ref={containerRef}
        className={`h-full w-full ${status === 'ready' ? 'block' : 'hidden'}`}
      />

      {/* Safe direct iframe fallback */}
      {status === 'iframe' && iframeSrc && (
        <iframe
          src={iframeSrc}
          title={`Плеер: ${title}`}
          allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          className="h-full w-full border-0"
        />
      )}

      {/* Loading state */}
      {status === 'loading' && (
        <div className="flex h-full w-full flex-col items-center justify-center gap-3 px-6 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-[#FFE01B]" />
          <p className="text-sm text-[#B3B3B3]">Загружаем плеер...</p>
        </div>
      )}

      {/* Blocked / ad blocker fallback */}
      {status === 'blocked' && (
        <div className="flex h-full w-full flex-col items-center justify-center gap-4 px-6 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#242424] text-[#FFE01B]">
            <AlertCircle className="h-6 w-6" />
          </div>
          <div className="max-w-md">
            <p className="font-display text-lg font-bold text-[#F5F5F5]">
              Плеер не удалось загрузить
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-[#9A9A9A]">
              Возможно, скрипт плеера заблокирован блокировщиком рекламы или
              ограничениями сети. Отключите блокировку для этого сайта и нажмите
              «Повторить».
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#FFE01B] px-5 py-2.5 font-display text-sm font-bold text-[#0F0F0F] transition-colors hover:bg-[#FFEB47]"
            >
              <RefreshCw className="h-4 w-4" />
              Повторить
            </button>
            {onFallbackToPlayer1 && (
              <button
                type="button"
                onClick={onFallbackToPlayer1}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#262626] px-5 py-2.5 font-display text-sm font-semibold text-[#F5F5F5] transition-colors hover:bg-[#333333]"
              >
                Открыть Плеер 1
              </button>
            )}
          </div>
        </div>
      )}

      {/* Video not found in balancer */}
      {status === 'not_found' && (
        <div className="flex h-full w-full flex-col items-center justify-center gap-3 px-6 text-center">
          <p className="font-display text-lg font-bold text-[#F5F5F5]">
            Видео пока недоступно
          </p>
          <p className="max-w-md text-sm text-[#9A9A9A]">
            Для этого тайтла источник в базе Vibix пока не найден. Попробуйте
            воспользоваться поиском — возможно, есть альтернативная карточка.
          </p>
          <div className="mt-1 flex flex-wrap items-center justify-center gap-3">
            {onFallbackToPlayer1 && (
              <button
                type="button"
                onClick={onFallbackToPlayer1}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#FFE01B] px-5 py-2 font-display text-sm font-bold text-[#0F0F0F] transition-colors hover:bg-[#FFEB47]"
              >
                Открыть Плеер 1
              </button>
            )}
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#262626] px-4 py-2 text-sm font-medium text-[#F5F5F5] hover:bg-[#333333]"
            >
              <RefreshCw className="h-4 w-4" />
              Проверить снова
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
