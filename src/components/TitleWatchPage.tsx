import {useEffect, useMemo, useState} from 'react';
import {ArrowLeft, Bookmark, BookmarkCheck, Film, Loader2} from 'lucide-react';
import {
  fetchMetadataItem,
  fetchTrending,
  fetchVibixItem,
  fetchVibixMeta,
  searchMetadataCatalog,
  searchVibixCatalog,
  type CatalogTitle,
  type SeasonEntry,
} from '../lib/kinoApi';
import {
  fetchCachedTrending,
  searchCachedCatalog,
  syncItemsToCatalogCache,
} from '../lib/supabaseClient';
import {CatalogPosterCard} from './CatalogPosterCard';
import {VibixPlayer} from './VibixPlayer';

interface TitleWatchPageProps {
  initialItem: CatalogTitle;
  isSaved: boolean;
  savedIdSet: Set<string>;
  initialSeason?: number;
  initialEpisode?: number;
  onBack: () => void;
  onOpenTitle: (item: CatalogTitle) => void;
  onToggleSave: (item: CatalogTitle) => void;
  onRecordHistory: (item: CatalogTitle, season?: number, episode?: number) => void;
}

export function TitleWatchPage({
  initialItem,
  isSaved,
  savedIdSet,
  initialSeason,
  initialEpisode,
  onBack,
  onOpenTitle,
  onToggleSave,
  onRecordHistory,
}: TitleWatchPageProps) {
  const [item, setItem] = useState<CatalogTitle>(initialItem);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [similarItems, setSimilarItems] = useState<CatalogTitle[]>([]);
  const [similarLoading, setSimilarLoading] = useState(false);
  const [seasons, setSeasons] = useState<SeasonEntry[]>(initialItem.seasons);
  const [voiceovers, setVoiceovers] = useState<string[]>(initialItem.voiceovers);
  const [selectedSeason, setSelectedSeason] = useState<number>(initialSeason ?? 1);
  const [selectedEpisode, setSelectedEpisode] = useState<number>(initialEpisode ?? 1);
  const [posterFailed, setPosterFailed] = useState(false);

  useEffect(() => {
    setItem(initialItem);
    setSeasons(initialItem.seasons);
    setVoiceovers(initialItem.voiceovers);
    setSelectedSeason(initialSeason ?? initialItem.seasons[0]?.season ?? 1);
    setSelectedEpisode(
      initialEpisode ?? initialItem.seasons[0]?.episodes[0] ?? 1
    );
    setPosterFailed(false);
  }, [initialItem.id, initialSeason, initialEpisode]);

  // Enrich details + seasons/voiceovers cleanly from proxy endpoints
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const loadDetails = async () => {
      setDetailsLoading(true);
      try {
        let enriched = initialItem;

        // Fetch full card from appropriate open endpoint
        if (initialItem.source === 'vibix' && initialItem.id) {
          const full = await fetchVibixItem(initialItem.id, controller.signal).catch(
            () => null
          );
          if (full && active) {
            enriched = {
              ...enriched,
              ...full,
              altPlayer: full.altPlayer ?? enriched.altPlayer,
              seasons: full.seasons.length > 0 ? full.seasons : enriched.seasons,
              voiceovers:
                full.voiceovers.length > 0 ? full.voiceovers : enriched.voiceovers,
            };
          }
        } else if (initialItem.source === 'metadata' && initialItem.id) {
          const full = await fetchMetadataItem(initialItem.id, controller.signal).catch(
            () => null
          );
          if (full && active) {
            enriched = {
              ...enriched,
              ...full,
              altPlayer: full.altPlayer ?? enriched.altPlayer,
              kpId: full.kpId ?? enriched.kpId,
              imdbId: full.imdbId ?? enriched.imdbId,
            };
          }
        }

        if (!active) return;
        setItem(enriched);
        if (enriched.seasons.length > 0) {
          setSeasons(enriched.seasons);
        }
        if (enriched.voiceovers.length > 0) {
          setVoiceovers(enriched.voiceovers);
        }

        // Fetch seasons/episodes/voiceovers via ikino.plus ext/meta
        let nextSeasons = enriched.seasons;
        let nextVoiceovers = enriched.voiceovers;
        if (enriched.kpId || enriched.imdbId) {
          const meta = await fetchVibixMeta(
            enriched.kpId,
            enriched.imdbId,
            enriched.mediaType,
            controller.signal
          ).catch(() => null);
          if (active && meta?.found) {
            if (meta.seasons.length > 0) {
              nextSeasons = meta.seasons;
              setSeasons(meta.seasons);
              setSelectedSeason((prev) =>
                meta.seasons.some((s) => s.season === prev)
                  ? prev
                  : meta.seasons[0].season
              );
            }
            if (meta.voiceovers.length > 0) {
              nextVoiceovers = meta.voiceovers;
              setVoiceovers(meta.voiceovers);
            }
          }
        }

        if (active) {
          syncItemsToCatalogCache([
            {
              ...enriched,
              seasons: nextSeasons,
              voiceovers: nextVoiceovers,
            },
          ]);
        }
      } finally {
        if (active) setDetailsLoading(false);
      }
    };

    void loadDetails();
    return () => {
      active = false;
      controller.abort();
    };
  }, [initialItem.id]);

  // Load similar titles based on primary genre (with trending fallback)
  const primaryGenre = item.genres[0] ?? '';

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const filterUnique = (list: CatalogTitle[]) => {
      const seen = new Set<string>([item.id]);
      const out: CatalogTitle[] = [];
      for (const candidate of list) {
        if (!candidate?.id || seen.has(candidate.id)) continue;
        seen.add(candidate.id);
        out.push(candidate);
        if (out.length >= 10) break;
      }
      return out;
    };

    const loadSimilar = async () => {
      setSimilarLoading(true);
      try {
        if (primaryGenre.length >= 2) {
          const cached = await searchCachedCatalog(primaryGenre, 16).catch(() => []);
          const cachedFiltered = filterUnique(cached);
          if (active && cachedFiltered.length > 0) {
            setSimilarItems(cachedFiltered);
            setSimilarLoading(false);
          }

          let live = await searchVibixCatalog(primaryGenre, 18, controller.signal).catch(
            () => []
          );
          if (live.length < 4 && active) {
            const metaLive = await searchMetadataCatalog(
              primaryGenre,
              item.mediaType,
              1,
              controller.signal
            ).catch(() => []);
            live = [...live, ...metaLive];
          }
          const merged = filterUnique(live);
          if (active && merged.length >= 4) {
            setSimilarItems(merged);
            syncItemsToCatalogCache(merged);
            return;
          }
        }

        // Fallback to trending of the same mediaType
        const cachedTrend = await fetchCachedTrending(item.mediaType, 16).catch(
          () => ({items: [] as CatalogTitle[]})
        );
        const trendFiltered = filterUnique(cachedTrend.items);
        if (active && trendFiltered.length > 0) {
          setSimilarItems(trendFiltered);
          setSimilarLoading(false);
          return;
        }

        const liveTrend = await fetchTrending(item.mediaType, 1, controller.signal).catch(
          () => ({items: [] as CatalogTitle[]})
        );
        if (active) {
          const filtered = filterUnique(liveTrend.items);
          setSimilarItems(filtered);
        }
      } finally {
        if (active) setSimilarLoading(false);
      }
    };

    void loadSimilar();
    return () => {
      active = false;
      controller.abort();
    };
  }, [item.id, item.mediaType, primaryGenre]);

  // Save to watch history in localStorage whenever user opens title or changes episode
  useEffect(() => {
    onRecordHistory(
      item,
      item.mediaType === 'tv' ? selectedSeason : undefined,
      item.mediaType === 'tv' ? selectedEpisode : undefined
    );
  }, [item.id, item.mediaType, selectedSeason, selectedEpisode]);

  const currentSeasonObj = useMemo(() => {
    return (
      seasons.find((s) => s.season === selectedSeason) ?? seasons[0] ?? null
    );
  }, [seasons, selectedSeason]);

  const handleSeasonSelect = (seasonNum: number) => {
    setSelectedSeason(seasonNum);
    const nextSeason = seasons.find((s) => s.season === seasonNum);
    if (nextSeason && nextSeason.episodes.length > 0) {
      setSelectedEpisode(nextSeason.episodes[0]);
    } else {
      setSelectedEpisode(1);
    }
  };

  return (
    <div className="mx-auto max-w-[1280px] px-5 pb-16 pt-5 sm:px-8 sm:pt-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-[#9A9A9A] transition-colors hover:text-[#FFE01B] focus:outline-none focus-visible:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Назад к каталогу
        </button>

        <button
          type="button"
          onClick={() => onToggleSave(item)}
          className={`inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
            isSaved
              ? 'bg-[#FFE01B] text-[#0F0F0F] hover:bg-[#FFEB47]'
              : 'bg-[#1F1F1F] text-[#F5F5F5] hover:bg-[#2B2B2B]'
          }`}
        >
          {isSaved ? (
            <>
              <BookmarkCheck className="h-4 w-4" />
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

      {/* Main title header above player */}
      <div className="mt-6">
        <h1
          className="font-display text-[clamp(1.75rem,3.4vw,2.6rem)] font-extrabold leading-[1.12] tracking-tight text-[#F5F5F5]"
          style={{textWrap: 'balance'}}
        >
          {item.title}
        </h1>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-[#9A9A9A]">
          {item.originalTitle && item.originalTitle !== item.title && (
            <>
              <span>{item.originalTitle}</span>
              <span aria-hidden="true">·</span>
            </>
          )}
          {item.rating && (
            <>
              <span className="font-semibold text-[#FFE01B] tabular-nums">
                {item.rating}
              </span>
              <span aria-hidden="true">·</span>
            </>
          )}
          {item.year && (
            <>
              <span className="tabular-nums">{item.year}</span>
              <span aria-hidden="true">·</span>
            </>
          )}
          <span>{item.mediaType === 'tv' ? 'Сериал' : 'Фильм'}</span>
          {item.runtime && (
            <>
              <span aria-hidden="true">·</span>
              <span>{item.runtime}</span>
            </>
          )}
          {item.ageRating && (
            <>
              <span aria-hidden="true">·</span>
              <span>{item.ageRating}</span>
            </>
          )}
        </div>
      </div>

      {/* Vibix player container */}
      <div className="mt-6">
        <VibixPlayer
          altPlayer={item.altPlayer}
          kpId={item.kpId}
          imdbId={item.imdbId}
          mediaType={item.mediaType}
          season={item.mediaType === 'tv' ? selectedSeason : undefined}
          episode={item.mediaType === 'tv' ? selectedEpisode : undefined}
          posterUrl={item.backdropUrl || item.posterUrl}
          title={item.title}
        />
      </div>

      {/* Season & Episode picker for series */}
      {item.mediaType === 'tv' && seasons.length > 0 && (
        <section className="mt-6 rounded-[22px] border border-white/[0.08] bg-[#1A1A1A] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold text-[#F5F5F5]">
              Сезоны и серии
            </h2>
            <span className="text-xs text-[#9A9A9A] tabular-nums">
              Выбрано: {selectedSeason} сезон · {selectedEpisode} серия
            </span>
          </div>

          <div className="no-scrollbar mt-4 flex flex-nowrap gap-2 overflow-x-auto pb-1">
            {seasons.map((s) => {
              const active = s.season === selectedSeason;
              return (
                <button
                  key={s.season}
                  type="button"
                  onClick={() => handleSeasonSelect(s.season)}
                  className={`cursor-pointer whitespace-nowrap rounded-xl px-4 py-2 text-sm font-medium tabular-nums transition-colors ${
                    active
                      ? 'bg-[#FFE01B] font-bold text-[#0F0F0F]'
                      : 'bg-[#262626] text-[#D4D4D4] hover:bg-[#323232]'
                  }`}
                >
                  Сезон {s.season}
                </button>
              );
            })}
          </div>

          {currentSeasonObj && currentSeasonObj.episodes.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {currentSeasonObj.episodes.map((ep) => {
                const active = ep === selectedEpisode;
                return (
                  <button
                    key={ep}
                    type="button"
                    onClick={() => setSelectedEpisode(ep)}
                    className={`min-w-[68px] cursor-pointer whitespace-nowrap rounded-xl px-3.5 py-2 text-sm font-medium tabular-nums transition-colors ${
                      active
                        ? 'bg-[#FFE01B] font-bold text-[#0F0F0F]'
                        : 'bg-[#262626] text-[#C8C8C8] hover:bg-[#323232] hover:text-white'
                    }`}
                  >
                    {ep} серия
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Voiceovers note if available */}
      {voiceovers.length > 0 && (
        <div className="mt-5 text-sm text-[#9A9A9A]">
          <span className="font-medium text-[#D4D4D4]">Озвучки: </span>
          {voiceovers.join(' · ')}
        </div>
      )}

      {/* Details & poster below player */}
      <section className="mt-8 grid grid-cols-1 gap-8 rounded-[24px] border border-white/[0.08] bg-[#1A1A1A] p-6 sm:p-8 md:grid-cols-[200px_1fr]">
        <div className="aspect-[2/3] w-full max-w-[200px] overflow-hidden rounded-[18px] bg-[#121212]">
          {item.posterUrl && !posterFailed ? (
            <img
              src={item.posterUrl}
              alt={`Постер: ${item.title}`}
              referrerPolicy="no-referrer"
              onError={() => setPosterFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[#555555]">
              <Film className="h-8 w-8" />
            </div>
          )}
        </div>

        <div className="flex flex-col">
          <div className="flex items-center gap-3">
            <h2 className="font-display text-xl font-bold text-[#F5F5F5]">
              О фильме
            </h2>
            {detailsLoading && (
              <Loader2 className="h-4 w-4 animate-spin text-[#9A9A9A]" />
            )}
          </div>

          <p className="mt-3 max-w-3xl text-[15.5px] leading-[1.7] text-[#C8C8C8]">
            {item.description || 'Описание для этого тайтла пока отсутствует.'}
          </p>

          <dl className="mt-6 grid grid-cols-1 gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
            {item.countries.length > 0 && (
              <div>
                <dt className="text-[#888888]">Страна</dt>
                <dd className="mt-0.5 text-[#E8E8E8]">
                  {item.countries.join(', ')}
                </dd>
              </div>
            )}
            {item.genres.length > 0 && (
              <div>
                <dt className="text-[#888888]">Жанр</dt>
                <dd className="mt-0.5 text-[#E8E8E8]">
                  {item.genres.join(', ')}
                </dd>
              </div>
            )}
            {item.director && (
              <div>
                <dt className="text-[#888888]">Режиссёр</dt>
                <dd className="mt-0.5 text-[#E8E8E8]">{item.director}</dd>
              </div>
            )}
            {item.altPlayer?.quality && (
              <div>
                <dt className="text-[#888888]">Качество</dt>
                <dd className="mt-0.5 text-[#E8E8E8]">
                  {item.altPlayer.quality}
                </dd>
              </div>
            )}
            {item.cast.length > 0 && (
              <div className="sm:col-span-2">
                <dt className="text-[#888888]">В ролях</dt>
                <dd className="mt-0.5 text-[#E8E8E8]">
                  {item.cast.join(', ')}
                </dd>
              </div>
            )}
          </dl>
        </div>
      </section>

      {/* Similar titles recommendations */}
      {(similarLoading || similarItems.length > 0) && (
        <section className="mt-12" aria-label="Похожие фильмы и сериалы">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="font-display text-[22px] font-bold tracking-tight text-[#F5F5F5] sm:text-[26px]">
              Похожие
            </h2>
            {primaryGenre && (
              <span className="text-sm text-[#8A8A8A]">{primaryGenre}</span>
            )}
          </div>

          {similarLoading && similarItems.length === 0 ? (
            <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-5">
              {Array.from({length: 5}).map((_, idx) => (
                <div key={idx} className="animate-pulse">
                  <div className="aspect-[2/3] w-full rounded-[20px] bg-[#1F1F1F]" />
                  <div className="mt-3 h-4 w-3/4 rounded bg-[#1F1F1F]" />
                  <div className="mt-1.5 h-3 w-1/2 rounded bg-[#1A1A1A]" />
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-5">
              {similarItems.map((similar) => (
                <CatalogPosterCard
                  key={`${similar.source}-${similar.id}`}
                  item={similar}
                  isSaved={savedIdSet.has(similar.id)}
                  onOpen={onOpenTitle}
                  onToggleSave={onToggleSave}
                />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
