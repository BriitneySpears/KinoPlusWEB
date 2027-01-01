import {useEffect, useState} from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Pause,
  Play,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {MovieItem} from '../data/catalog';
import {PosterVisual} from './PosterVisual';

interface MovieModalProps {
  movie: MovieItem | null;
  startPlaying?: boolean;
  isSaved: boolean;
  onToggleSave: (id: string) => void;
  onClose: () => void;
}

const TOTAL_SECONDS = 165;

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function MovieModal({
  movie,
  startPlaying = false,
  isSaved,
  onToggleSave,
  onClose,
}: MovieModalProps) {
  const [mode, setMode] = useState<'details' | 'player'>(
    startPlaying ? 'player' : 'details'
  );
  const [isPlaying, setIsPlaying] = useState(startPlaying);
  const [currentTime, setCurrentTime] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [quality, setQuality] = useState<'1080p' | '4K'>('4K');
  const [audio, setAudio] = useState<'Русский' | 'Оригинал'>('Русский');

  useEffect(() => {
    setMode(startPlaying ? 'player' : 'details');
    setIsPlaying(startPlaying);
    setCurrentTime(0);
  }, [movie?.id, startPlaying]);

  useEffect(() => {
    if (!movie) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [movie, onClose]);

  useEffect(() => {
    if (!movie || mode !== 'player' || !isPlaying) return;
    const timer = window.setInterval(() => {
      setCurrentTime((prev) => (prev >= TOTAL_SECONDS ? 0 : prev + 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [movie, mode, isPlaying]);

  if (!movie) return null;

  const progress = (currentTime / TOTAL_SECONDS) * 100;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="movie-modal-title"
      onClick={onClose}
    >
      <div
        className="relative max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-[28px] border border-white/[0.08] bg-[#1A1A1A] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 z-20 flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl bg-[#292929]/90 text-[#F5F5F5] transition-colors hover:bg-[#363636] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE01B]"
          aria-label="Закрыть окно"
        >
          <X className="h-5 w-5" />
        </button>

        {mode === 'player' ? (
          <div className="flex flex-col">
            <div className="relative aspect-video w-full overflow-hidden rounded-t-[28px] bg-[#0A0A0A]">
              <PosterVisual
                movie={movie}
                className="opacity-50 transition-opacity duration-200"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-black/40" />

              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className="flex h-16 w-16 cursor-pointer items-center justify-center rounded-full bg-[#FFE01B] text-[#0F0F0F] transition-transform duration-150 hover:scale-105 hover:bg-[#FFEB47] focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  aria-label={isPlaying ? 'Пауза' : 'Воспроизвести'}
                >
                  {isPlaying ? (
                    <Pause className="h-7 w-7 fill-current" />
                  ) : (
                    <Play className="ml-0.5 h-7 w-7 fill-current" />
                  )}
                </button>
                <p className="text-sm text-white/80">
                  {isPlaying
                    ? `Идёт демонстрационный просмотр · ${quality}`
                    : 'Нажмите, чтобы продолжить просмотр'}
                </p>
              </div>

              <div className="absolute left-6 right-16 top-5">
                <h2
                  id="movie-modal-title"
                  className="font-display text-lg font-bold text-white"
                >
                  {movie.title}
                </h2>
                <p className="text-xs text-white/65">
                  {movie.year} · {movie.genreLabel} · {movie.duration}
                </p>
              </div>

              <div className="absolute inset-x-0 bottom-0 px-6 pb-5 pt-10">
                <div className="mb-3 flex items-center gap-3">
                  <span className="w-10 text-xs text-white/80 tabular-nums">
                    {formatTime(currentTime)}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={TOTAL_SECONDS}
                    value={currentTime}
                    onChange={(e) => setCurrentTime(Number(e.target.value))}
                    className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-white/20 accent-[#FFE01B]"
                    aria-label="Перемотка видео"
                  />
                  <span className="w-10 text-right text-xs text-white/65 tabular-nums">
                    {formatTime(TOTAL_SECONDS)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsPlaying((p) => !p)}
                      className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg bg-white/10 text-white transition-colors hover:bg-white/20"
                      aria-label={isPlaying ? 'Пауза' : 'Воспроизвести'}
                    >
                      {isPlaying ? (
                        <Pause className="h-4 w-4" />
                      ) : (
                        <Play className="h-4 w-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsMuted((m) => !m)}
                      className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg bg-white/10 text-white transition-colors hover:bg-white/20"
                      aria-label={isMuted ? 'Включить звук' : 'Выключить звук'}
                    >
                      {isMuted ? (
                        <VolumeX className="h-4 w-4" />
                      ) : (
                        <Volume2 className="h-4 w-4" />
                      )}
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex items-center rounded-lg bg-white/10 p-0.5 text-xs">
                      {(['Русский', 'Оригинал'] as const).map((track) => (
                        <button
                          key={track}
                          type="button"
                          onClick={() => setAudio(track)}
                          className={`cursor-pointer whitespace-nowrap rounded-md px-2.5 py-1 transition-colors ${
                            audio === track
                              ? 'bg-[#FFE01B] font-medium text-[#0F0F0F]'
                              : 'text-white/75 hover:text-white'
                          }`}
                        >
                          {track}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center rounded-lg bg-white/10 p-0.5 text-xs">
                      {(['1080p', '4K'] as const).map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => setQuality(q)}
                          className={`cursor-pointer whitespace-nowrap rounded-md px-2.5 py-1 tabular-nums transition-colors ${
                            quality === q
                              ? 'bg-[#FFE01B] font-medium text-[#0F0F0F]'
                              : 'text-white/75 hover:text-white'
                          }`}
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="sr-only" aria-live="polite">
                  Прогресс {Math.round(progress)}%
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setMode('details');
                }}
                className="cursor-pointer whitespace-nowrap text-sm text-[#9A9A9A] transition-colors hover:text-[#F5F5F5]"
              >
                ← Вернуться к описанию
              </button>

              <button
                type="button"
                onClick={() => onToggleSave(movie.id)}
                className="flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-xl bg-[#262626] px-4 py-2 text-sm font-medium text-[#F5F5F5] transition-colors hover:bg-[#333333]"
              >
                {isSaved ? (
                  <>
                    <BookmarkCheck className="h-4 w-4 text-[#FFE01B]" />
                    В избранном
                  </>
                ) : (
                  <>
                    <Bookmark className="h-4 w-4" />
                    В избранное
                  </>
                )}
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-7 p-6 sm:p-8 md:grid-cols-[240px_1fr] md:items-start">
            <div className="aspect-[3/4] w-full max-w-[260px] overflow-hidden rounded-[20px] bg-[#242424]">
              <PosterVisual movie={movie} />
            </div>

            <div className="flex flex-col pt-1 md:pr-8">
              <div className="flex flex-wrap items-center gap-2 text-sm text-[#9A9A9A]">
                <span className="font-semibold text-[#FFE01B] tabular-nums">
                  {movie.rating}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{movie.year}</span>
                <span aria-hidden="true">·</span>
                <span>{movie.genreLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{movie.duration}</span>
                <span aria-hidden="true">·</span>
                <span>{movie.ageRating}</span>
              </div>

              <h2
                id="movie-modal-title"
                className="font-display mt-3 text-3xl font-bold tracking-tight text-[#F5F5F5]"
                style={{textWrap: 'balance'}}
              >
                {movie.title}
              </h2>

              <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-[#C2C2C2]">
                {movie.description}
              </p>

              <dl className="mt-5 grid grid-cols-1 gap-2.5 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-[#888888]">Страна</dt>
                  <dd className="text-[#E6E6E6]">{movie.country}</dd>
                </div>
                <div>
                  <dt className="text-[#888888]">Режиссёр</dt>
                  <dd className="text-[#E6E6E6]">{movie.director}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-[#888888]">В ролях</dt>
                  <dd className="text-[#E6E6E6]">{movie.cast.join(', ')}</dd>
                </div>
              </dl>

              <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => {
                    setMode('player');
                    setIsPlaying(true);
                  }}
                  className="flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-[#FFE01B] px-6 py-3.5 font-display text-[15px] font-bold text-[#0F0F0F] transition-colors duration-150 hover:bg-[#FFEB47] focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Смотреть
                </button>

                <button
                  type="button"
                  onClick={() => onToggleSave(movie.id)}
                  className="flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-[#2A2A2A] px-6 py-3.5 font-display text-[15px] font-semibold text-[#F5F5F5] transition-colors duration-150 hover:bg-[#363636] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE01B]"
                >
                  {isSaved ? (
                    <>
                      <BookmarkCheck className="h-4 w-4 text-[#FFE01B]" />
                      Сохранено
                    </>
                  ) : (
                    <>
                      <Bookmark className="h-4 w-4" />
                      В избранное
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
