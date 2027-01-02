import {useEffect, useRef, useState} from 'react';
import Hls from 'hls.js';
import {AlertCircle, Loader2, RefreshCw} from 'lucide-react';
import {sanitizeHttpUrl} from '../lib/kinoApi';

interface StreamPlayerProps {
  url: string | null;
  posterUrl?: string | null;
  title: string;
  onFallbackToPlayer2?: () => void;
}

function isHlsStream(url: string): boolean {
  return /\.m3u8(?:[?#]|$)/i.test(url) || url.toLowerCase().includes('m3u8');
}

function isIkinoHost(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === 'ikino.plus' || host.endsWith('.ikino.plus');
  } catch {
    return false;
  }
}

export function StreamPlayer({
  url,
  posterUrl,
  title,
  onFallbackToPlayer2,
}: StreamPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const resumeTimeRef = useRef<number>(0);

  const [status, setStatus] = useState<'loading' | 'ready' | 'error' | 'empty'>('loading');
  const [errorMsg, setErrorMsg] = useState('');
  const [retryToken, setRetryToken] = useState(0);

  const safeUrl = sanitizeHttpUrl(url);
  const safePoster = sanitizeHttpUrl(posterUrl);
  const videoCrossOrigin: 'anonymous' | undefined =
    safeUrl && !isHlsStream(safeUrl) && isIkinoHost(safeUrl)
      ? 'anonymous'
      : undefined;

  const prevTitleRef = useRef<string>('');
  useEffect(() => {
    if (prevTitleRef.current !== title) {
      resumeTimeRef.current = 0;
      prevTitleRef.current = title;
    }
  }, [title]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    let cancelled = false;

    const cleanupHls = () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };

    cleanupHls();

    if (!safeUrl) {
      video.pause();
      video.removeAttribute('src');
      video.removeAttribute('crossorigin');
      setStatus('empty');
      return;
    }

    setStatus('loading');
    setErrorMsg('');

    const targetResume = resumeTimeRef.current;
    let sought = false;
    const restoreTime = () => {
      if (sought) return;
      if (targetResume > 2 && Number.isFinite(video.duration) && video.duration > targetResume + 2) {
        sought = true;
        try {
          video.currentTime = targetResume;
        } catch {
          // Ignore seek errors on unseekable streams
        }
      }
    };

    const markReady = () => {
      if (cancelled) return;
      restoreTime();
      setStatus('ready');
    };

    const handleTimeUpdate = () => {
      if (video.currentTime > 1) {
        resumeTimeRef.current = video.currentTime;
      }
    };

    const handleVideoError = () => {
      if (cancelled) return;
      if (!video.getAttribute('src') && !hlsRef.current) return;
      setErrorMsg(
        'Не удалось воспроизвести видеопоток. Попробуйте сменить озвучку или переключиться на Плеер 2.'
      );
      setStatus('error');
    };

    video.addEventListener('loadedmetadata', markReady);
    video.addEventListener('loadeddata', markReady);
    video.addEventListener('canplay', markReady);
    video.addEventListener('playing', markReady);
    video.addEventListener('timeupdate', handleTimeUpdate);
    video.addEventListener('error', handleVideoError);

    if (isHlsStream(safeUrl)) {
      // Check native HLS FIRST (iOS / iPadOS / macOS Safari) before MSE/hls.js
      if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.removeAttribute('crossorigin');
        video.src = safeUrl;
      } else if (Hls.isSupported()) {
        video.crossOrigin = 'anonymous';
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: false,
          backBufferLength: 60,
        });
        hlsRef.current = hls;

        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          markReady();
        });

        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (!data.fatal || cancelled) return;
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            setErrorMsg('Ошибка загрузки HLS-потока. Проверьте соединение или попробуйте Плеер 2.');
            setStatus('error');
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
          } else {
            cleanupHls();
            setErrorMsg('Поток недоступен в этом браузере. Попробуйте Плеер 2.');
            setStatus('error');
          }
        });

        hls.loadSource(safeUrl);
        hls.attachMedia(video);
      } else {
        setErrorMsg('Ваш браузер не поддерживает HLS-потоки (.m3u8).');
        setStatus('error');
      }
    } else {
      // ikino.plus/stream/... requires CORS Origin (corpkn.com) to return Cross-Origin-Resource-Policy: cross-origin
      if (isIkinoHost(safeUrl)) {
        video.crossOrigin = 'anonymous';
      } else {
        video.removeAttribute('crossorigin');
      }
      video.src = safeUrl;
    }

    return () => {
      cancelled = true;
      video.removeEventListener('loadedmetadata', markReady);
      video.removeEventListener('loadeddata', markReady);
      video.removeEventListener('canplay', markReady);
      video.removeEventListener('playing', markReady);
      video.removeEventListener('timeupdate', handleTimeUpdate);
      video.removeEventListener('error', handleVideoError);
      cleanupHls();
    };
  }, [safeUrl, retryToken]);

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-[22px] border border-white/[0.08] bg-[#080808]">
      {/* Never set referrerPolicy="no-referrer" here: ikino.plus/stream requires corpkn.com Origin/Referer */}
      <video
        ref={videoRef}
        controls
        playsInline
        preload="metadata"
        crossOrigin={videoCrossOrigin}
        poster={safePoster ?? undefined}
        aria-label={`Плеер: ${title}`}
        className={`h-full w-full bg-black ${status === 'error' || status === 'empty' ? 'hidden' : 'block'}`}
      />

      {status === 'loading' && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/55 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-[#FFE01B]" />
          <p className="text-sm text-[#C8C8C8]">Загружаем поток...</p>
        </div>
      )}

      {status === 'empty' && (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-6 text-center">
          <p className="font-display text-lg font-bold text-[#F5F5F5]">
            Поток для этой серии пока не найден
          </p>
          <p className="max-w-md text-sm text-[#9A9A9A]">
            Выберите другую серию или переключитесь на Плеер 2.
          </p>
          {onFallbackToPlayer2 && (
            <button
              type="button"
              onClick={onFallbackToPlayer2}
              className="mt-2 cursor-pointer rounded-xl bg-[#FFE01B] px-5 py-2.5 font-display text-sm font-bold text-[#0F0F0F] transition-colors hover:bg-[#FFEB47]"
            >
              Открыть Плеер 2
            </button>
          )}
        </div>
      )}

      {status === 'error' && (
        <div className="flex h-full w-full flex-col items-center justify-center gap-4 px-6 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#242424] text-[#FFE01B]">
            <AlertCircle className="h-6 w-6" />
          </div>
          <div className="max-w-md">
            <p className="font-display text-lg font-bold text-[#F5F5F5]">
              Не удалось запустить видео
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-[#9A9A9A]">
              {errorMsg}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setRetryToken((n) => n + 1)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#FFE01B] px-5 py-2.5 font-display text-sm font-bold text-[#0F0F0F] transition-colors hover:bg-[#FFEB47]"
            >
              <RefreshCw className="h-4 w-4" />
              Повторить
            </button>
            {onFallbackToPlayer2 && (
              <button
                type="button"
                onClick={onFallbackToPlayer2}
                className="cursor-pointer rounded-xl bg-[#262626] px-5 py-2.5 font-display text-sm font-semibold text-[#F5F5F5] transition-colors hover:bg-[#323232]"
              >
                Открыть Плеер 2
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
