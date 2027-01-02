import {useCallback, useEffect, useRef, useState} from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  LogOut,
  Menu,
  Search,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {BrandLogo} from './components/BrandLogo';
import {CatalogPosterCard} from './components/CatalogPosterCard';
import {TitleWatchPage} from './components/TitleWatchPage';
import {AuthModal} from './components/AuthModal';
import {SiteFooter} from './components/SiteFooter';
import {InfoPageView} from './components/InfoPageView';
import {NewsletterAdminPage} from './components/NewsletterAdminPage';
import {UnsubscribePage} from './components/UnsubscribePage';
import {ErrorPage, type ErrorPageCode} from './components/ErrorPage';
import {INFO_PAGE_ORDER, type InfoPageId} from './data/legalPages';
import {GENRES, type GenreId} from './data/catalog';
import {
  fetchMetadataItem,
  fetchPartnerAnime,
  fetchPartnerCatalog,
  fetchPartnerTitle,
  fetchTrending,
  fetchVibixItem,
  mergePartnerAndVibixResults,
  searchMetadataCatalog,
  searchVibixCatalog,
  type CatalogTitle,
  type TitleSource,
  type WatchHistoryItem,
} from './lib/kinoApi';
import {
  clearUserWatchHistory,
  deleteUserFavorite,
  fetchCachedItemById,
  fetchCachedTrending,
  loadOrCreateProfile,
  loadUserFavorites,
  loadUserWatchHistory,
  searchCachedCatalog,
  supabase,
  syncItemsToCatalogCache,
  upsertUserFavorite,
  upsertUserWatchHistory,
} from './lib/supabaseClient';

type MediaFilter = 'all' | 'movie' | 'tv' | 'releases' | 'anime' | 'saved';

interface UserProfile {
  id: string;
  name: string;
  email: string;
}

const STORAGE_SAVED_KEY = 'kinoplus_saved_titles_v2';
const STORAGE_HISTORY_KEY = 'kinoplus_watch_history_v1';
const MAX_HISTORY_ITEMS = 16;
const TRENDING_CACHE_TTL_MS = 30 * 60 * 1000;

const ERROR_ROUTE_CODES: ErrorPageCode[] = [
  '401',
  '403',
  '404',
  '500',
  '503',
  'offline',
];

function parseHashRoute(): {
  infoPage: InfoPageId | null;
  watch: {source: TitleSource; id: string} | null;
  admin: boolean;
  unsubscribeToken: string | null;
  errorPage: ErrorPageCode | null;
} {
  const rawHash = window.location.hash.replace(/^#\/?/, '').trim();
  const [pathPart, queryPart = ''] = rawHash.split('?');
  const clean = pathPart.replace(/\/+$/, '').trim();

  if (!clean) {
    const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
    if (pathname !== '/' && pathname !== '/index.html') {
      return {
        infoPage: null,
        watch: null,
        admin: false,
        unsubscribeToken: null,
        errorPage: '404',
      };
    }
    return {
      infoPage: null,
      watch: null,
      admin: false,
      unsubscribeToken: null,
      errorPage: null,
    };
  }

  if (ERROR_ROUTE_CODES.includes(clean as ErrorPageCode)) {
    return {
      infoPage: null,
      watch: null,
      admin: false,
      unsubscribeToken: null,
      errorPage: clean as ErrorPageCode,
    };
  }

  if (clean === 'admin') {
    return {
      infoPage: null,
      watch: null,
      admin: true,
      unsubscribeToken: null,
      errorPage: null,
    };
  }

  if (clean === 'unsubscribe') {
    const token =
      new URLSearchParams(queryPart).get('token')?.trim() ||
      new URLSearchParams(window.location.search).get('token')?.trim() ||
      '';
    return {
      infoPage: null,
      watch: null,
      admin: false,
      unsubscribeToken: token,
      errorPage: null,
    };
  }

  if (INFO_PAGE_ORDER.includes(clean as InfoPageId)) {
    return {
      infoPage: clean as InfoPageId,
      watch: null,
      admin: false,
      unsubscribeToken: null,
      errorPage: null,
    };
  }

  const watchMatch = /^watch\/(partner|vibix|metadata)\/([a-zA-Z0-9_.-]{1,80})$/.exec(clean);
  if (watchMatch) {
    return {
      infoPage: null,
      watch: {
        source: watchMatch[1] as TitleSource,
        id: watchMatch[2],
      },
      admin: false,
      unsubscribeToken: null,
      errorPage: null,
    };
  }

  return {
    infoPage: null,
    watch: null,
    admin: false,
    unsubscribeToken: null,
    errorPage: '404',
  };
}

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [activeGenre, setActiveGenre] = useState<GenreId | null>(null);
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>('all');

  const [trendingItems, setTrendingItems] = useState<CatalogTitle[]>([]);
  const [trendingPage, setTrendingPage] = useState(1);
  const [trendingTotalPages, setTrendingTotalPages] = useState(1);
  const [partnerOffset, setPartnerOffset] = useState(0);
  const [partnerHasMore, setPartnerHasMore] = useState(false);
  const [trendingLoading, setTrendingLoading] = useState(true);
  const [trendingLoadingMore, setTrendingLoadingMore] = useState(false);
  const [trendingError, setTrendingError] = useState<string | null>(null);
  const [trendingReloadToken, setTrendingReloadToken] = useState(0);

  const [searchResults, setSearchResults] = useState<CatalogTitle[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchReloadToken, setSearchReloadToken] = useState(0);

  const [menuOpen, setMenuOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);

  const [activeInfoPage, setActiveInfoPage] = useState<InfoPageId | null>(
    () => parseHashRoute().infoPage
  );
  const [activeAdminPage, setActiveAdminPage] = useState<boolean>(
    () => parseHashRoute().admin
  );
  const [unsubscribeToken, setUnsubscribeToken] = useState<string | null>(
    () => parseHashRoute().unsubscribeToken
  );
  const [activeErrorPage, setActiveErrorPage] = useState<ErrorPageCode | null>(
    () => parseHashRoute().errorPage
  );
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [activeTitle, setActiveTitle] = useState<CatalogTitle | null>(null);
  const [activeResume, setActiveResume] = useState<{
    season?: number;
    episode?: number;
  }>({});

  const [savedItems, setSavedItems] = useState<CatalogTitle[]>(() =>
    readJsonStorage<CatalogTitle[]>(STORAGE_SAVED_KEY, [])
  );
  const [watchHistory, setWatchHistory] = useState<WatchHistoryItem[]>(() =>
    readJsonStorage<WatchHistoryItem[]>(STORAGE_HISTORY_KEY, [])
  );
  const [user, setUser] = useState<UserProfile | null>(null);

  const catalogRef = useRef<HTMLElement>(null);
  const genresRef = useRef<HTMLElement>(null);
  const genreScrollRef = useRef<HTMLDivElement>(null);
  const savedItemsRef = useRef<CatalogTitle[]>(savedItems);
  const watchHistoryRef = useRef<WatchHistoryItem[]>(watchHistory);
  const syncedUserIdRef = useRef<string | null>(null);
  const userRef = useRef<UserProfile | null>(null);

  savedItemsRef.current = savedItems;
  watchHistoryRef.current = watchHistory;
  userRef.current = user;

  // Persist favorites and watch history locally as fast offline cache
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SAVED_KEY, JSON.stringify(savedItems));
    } catch {
      // Ignore storage quota issues
    }
  }, [savedItems]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(watchHistory));
    } catch {
      // Ignore storage quota issues
    }
  }, [watchHistory]);

  // Track browser online/offline state for calm error handling
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Supabase Auth session listener & cross-device profile/favorites/history sync
  useEffect(() => {
    if (!supabase) return;
    let active = true;

    const hydrateUser = async (
      authUser: {id: string; email?: string | null; user_metadata?: Record<string, unknown>} | null
    ) => {
      if (!authUser || !authUser.email) {
        syncedUserIdRef.current = null;
        if (active) setUser(null);
        return;
      }

      const email = authUser.email;
      const fallbackName =
        typeof authUser.user_metadata?.display_name === 'string'
          ? authUser.user_metadata.display_name
          : '';
      const displayName = await loadOrCreateProfile(authUser.id, email, fallbackName);
      if (!active) return;
      setUser({id: authUser.id, email, name: displayName});

      if (syncedUserIdRef.current === authUser.id) return;
      syncedUserIdRef.current = authUser.id;

      const [remoteFavs, remoteHistory] = await Promise.all([
        loadUserFavorites(authUser.id),
        loadUserWatchHistory(authUser.id),
      ]);
      if (!active) return;

      // Merge remote + local favorites and push local-only entries to Supabase
      const localFavs = savedItemsRef.current;
      const remoteFavIds = new Set(remoteFavs.map((i) => i.id));
      const localOnlyFavs = localFavs.filter((i) => !remoteFavIds.has(i.id));
      const mergedFavs = [...remoteFavs, ...localOnlyFavs];
      setSavedItems(mergedFavs);
      if (localOnlyFavs.length > 0) {
        void Promise.all(localOnlyFavs.map((i) => upsertUserFavorite(authUser.id, i)));
      }

      // Merge remote + local watch history by newest watchedAt
      const historyMap = new Map<string, WatchHistoryItem>();
      for (const entry of remoteHistory) historyMap.set(entry.id, entry);
      const localOnlyHistory: WatchHistoryItem[] = [];
      for (const entry of watchHistoryRef.current) {
        const existing = historyMap.get(entry.id);
        if (!existing || entry.watchedAt > existing.watchedAt) {
          historyMap.set(entry.id, entry);
          localOnlyHistory.push(entry);
        }
      }
      const mergedHistory = Array.from(historyMap.values())
        .sort((a, b) => b.watchedAt - a.watchedAt)
        .slice(0, MAX_HISTORY_ITEMS);
      setWatchHistory(mergedHistory);
      if (localOnlyHistory.length > 0) {
        void Promise.all(
          localOnlyHistory.map((e) => upsertUserWatchHistory(authUser.id, e))
        );
      }
    };

    void supabase.auth.getSession().then(({data}) => {
      void hydrateUser(data.session?.user ?? null);
    });

    const {data: sub} = supabase.auth.onAuthStateChange((_event, session) => {
      void hydrateUser(session?.user ?? null);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  // Debounce live search by 300ms
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Load catalog feed for active tab: Trending (/metadata/trending), Наши релизы (/partner/catalog), or Аниме (/partner/anime)
  const feedMode =
    mediaFilter === 'releases'
      ? 'releases'
      : mediaFilter === 'anime'
        ? 'anime'
        : mediaFilter === 'movie'
          ? 'movie'
          : mediaFilter === 'tv'
            ? 'tv'
            : 'all';

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const load = async () => {
      setTrendingError(null);
      setTrendingLoading(true);
      setPartnerOffset(0);
      setPartnerHasMore(false);

      if (feedMode === 'releases') {
        try {
          const res = await fetchPartnerCatalog(
            {type: 'all', limit: 60, offset: 0},
            controller.signal
          );
          if (!active) return;
          setTrendingItems(res.items);
          setPartnerOffset(res.items.length);
          setPartnerHasMore(res.hasMore);
          syncItemsToCatalogCache(res.items);
        } catch (err) {
          if (!active || controller.signal.aborted) return;
          setTrendingError(
            err instanceof Error
              ? err.message
              : 'Не удалось загрузить каталог релизов. Попробуйте позже.'
          );
        } finally {
          if (active) setTrendingLoading(false);
        }
        return;
      }

      if (feedMode === 'anime') {
        try {
          const res = await fetchPartnerAnime(
            {limit: 60, offset: 0},
            controller.signal
          );
          if (!active) return;
          setTrendingItems(res.items);
          setPartnerOffset(res.items.length);
          setPartnerHasMore(res.hasMore);
          syncItemsToCatalogCache(res.items);
        } catch (err) {
          if (!active || controller.signal.aborted) return;
          setTrendingError(
            err instanceof Error
              ? err.message
              : 'Не удалось загрузить каталог аниме. Попробуйте позже.'
          );
        } finally {
          if (active) setTrendingLoading(false);
        }
        return;
      }

      const apiType = feedMode;
      let showedCache = false;
      let cacheFresh = false;
      try {
        const cached = await fetchCachedTrending(apiType, 20);
        if (!active) return;
        if (cached.items.length > 0) {
          showedCache = true;
          setTrendingItems(cached.items);
          setTrendingPage(1);
          setTrendingTotalPages(2);
          setTrendingLoading(false);
          if (cached.updatedAt) {
            const age = Date.now() - Date.parse(cached.updatedAt);
            cacheFresh = Number.isFinite(age) && age < TRENDING_CACHE_TTL_MS;
          }
        }
      } catch {
        // Proceed to live fetch
      }

      if (cacheFresh && trendingReloadToken === 0) {
        return;
      }

      try {
        const res = await fetchTrending(apiType, 1, controller.signal);
        if (!active) return;
        setTrendingItems(res.items);
        setTrendingPage(res.page);
        setTrendingTotalPages(res.totalPages);
        syncItemsToCatalogCache(res.items, {
          isTrending: true,
          trendingCategory: apiType,
          baseRank: 0,
        });
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        if (!showedCache) {
          setTrendingError(
            err instanceof Error
              ? err.message
              : 'Не удалось загрузить тренды. Попробуйте позже.'
          );
        }
      } finally {
        if (active) setTrendingLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [feedMode, trendingReloadToken]);

  const handleLoadMoreTrending = async () => {
    if (trendingLoadingMore) return;

    if (feedMode === 'releases' || feedMode === 'anime') {
      if (!partnerHasMore) return;
      setTrendingLoadingMore(true);
      try {
        const res =
          feedMode === 'anime'
            ? await fetchPartnerAnime({limit: 60, offset: partnerOffset})
            : await fetchPartnerCatalog({
                type: 'all',
                limit: 60,
                offset: partnerOffset,
              });
        setTrendingItems((prev) => {
          const seen = new Set(prev.map((i) => i.id));
          const unique = res.items.filter((i) => !seen.has(i.id));
          return [...prev, ...unique];
        });
        setPartnerOffset((prev) => prev + res.items.length);
        setPartnerHasMore(res.hasMore);
        syncItemsToCatalogCache(res.items);
      } catch {
        // Keep existing items visible
      } finally {
        setTrendingLoadingMore(false);
      }
      return;
    }

    if (trendingPage >= trendingTotalPages) return;
    const nextPage = trendingPage + 1;
    const apiType = feedMode;
    const currentLen = trendingItems.length;

    setTrendingLoadingMore(true);
    try {
      const res = await fetchTrending(apiType, nextPage);
      setTrendingItems((prev) => {
        const seen = new Set(prev.map((i) => i.id));
        const unique = res.items.filter((i) => !seen.has(i.id));
        return [...prev, ...unique];
      });
      setTrendingPage(res.page);
      setTrendingTotalPages(res.totalPages);
      syncItemsToCatalogCache(res.items, {
        isTrending: true,
        trendingCategory: apiType,
        baseRank: currentLen,
      });
    } catch {
      // Keep existing items visible
    } finally {
      setTrendingLoadingMore(false);
    }
  };

  // Unified parallel search across Partner (/api/partner/catalog) + Vibix (/api/ext/search) + instant cache
  const effectiveSearchQuery = useCallback(() => {
    if (debouncedQuery.length >= 2) return debouncedQuery;
    if (activeGenre) {
      return GENRES.find((g) => g.id === activeGenre)?.name ?? '';
    }
    return '';
  }, [debouncedQuery, activeGenre]);

  const activeQueryString = effectiveSearchQuery();

  useEffect(() => {
    if (!activeQueryString || activeQueryString.length < 2) {
      setSearchResults([]);
      setSearchError(null);
      setSearchLoading(false);
      return;
    }

    const controller = new AbortController();
    let active = true;

    const runSearch = async () => {
      setSearchLoading(true);
      setSearchError(null);
      let showedCache = false;

      try {
        const cached = await searchCachedCatalog(activeQueryString, 24);
        if (!active) return;
        if (cached.length > 0) {
          showedCache = true;
          setSearchResults(cached);
          setSearchLoading(false);
        }
      } catch {
        // Proceed to live search
      }

      try {
        if (mediaFilter === 'anime') {
          const animeRes = await fetchPartnerAnime(
            {q: activeQueryString, limit: 60, offset: 0},
            controller.signal
          );
          if (!active) return;
          setSearchResults(animeRes.items);
          if (animeRes.items.length > 0) {
            syncItemsToCatalogCache(animeRes.items);
          }
          return;
        }

        const [partnerOutcome, vibixOutcome] = await Promise.allSettled([
          fetchPartnerCatalog(
            {type: 'all', q: activeQueryString, limit: 60, offset: 0},
            controller.signal
          ),
          searchVibixCatalog(activeQueryString, 30, controller.signal),
        ]);

        if (!active || controller.signal.aborted) return;

        const partnerItems =
          partnerOutcome.status === 'fulfilled' ? partnerOutcome.value.items : [];
        const vibixItems =
          vibixOutcome.status === 'fulfilled' ? vibixOutcome.value : [];

        let merged = mergePartnerAndVibixResults(partnerItems, vibixItems);

        if (
          merged.length === 0 &&
          partnerOutcome.status === 'rejected' &&
          vibixOutcome.status === 'rejected'
        ) {
          throw partnerOutcome.reason;
        }

        if (merged.length === 0 && active) {
          merged = await searchMetadataCatalog(
            activeQueryString,
            'all',
            1,
            controller.signal
          );
        }

        if (!active) return;
        setSearchResults(merged);
        if (merged.length > 0) {
          syncItemsToCatalogCache(merged);
        }
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        try {
          const fallbackItems = await searchMetadataCatalog(
            activeQueryString,
            'all',
            1,
            controller.signal
          );
          if (!active) return;
          setSearchResults(fallbackItems);
          if (fallbackItems.length > 0) {
            syncItemsToCatalogCache(fallbackItems);
          }
        } catch {
          if (!active) return;
          if (!showedCache) {
            setSearchError(
              err instanceof Error
                ? err.message
                : 'Не удалось выполнить поиск. Попробуйте ещё раз.'
            );
          }
        }
      } finally {
        if (active) setSearchLoading(false);
      }
    };

    void runSearch();
    return () => {
      active = false;
      controller.abort();
    };
  }, [activeQueryString, mediaFilter === 'anime', searchReloadToken]);

  // Restore direct #/watch/... or #/terms or #/admin or #/unsubscribe or error pages on load / back / forward
  const restoreWatchFromHash = useCallback(
    async (source: TitleSource, id: string) => {
      let hasAnyPreview = false;

      const fromSaved = savedItemsRef.current.find((i) => i.id === id);
      if (fromSaved) {
        setActiveErrorPage(null);
        setActiveTitle(fromSaved);
        return;
      }
      const fromHistory = watchHistoryRef.current.find((h) => h.id === id);
      if (fromHistory) {
        hasAnyPreview = true;
        setActiveErrorPage(null);
        setActiveResume({
          season: fromHistory.season,
          episode: fromHistory.episode,
        });
        setActiveTitle({
          id: fromHistory.id,
          source: fromHistory.source,
          mediaType: fromHistory.mediaType,
          title: fromHistory.title,
          year: fromHistory.year,
          rating: null,
          runtime: null,
          countries: [],
          genres: [],
          cast: [],
          description: '',
          posterUrl: fromHistory.posterUrl,
          backdropUrl: null,
          kpId: fromHistory.kpId,
          imdbId: fromHistory.imdbId,
          altPlayer: null,
          seasons: [],
          voiceovers: [],
        });
      }

      const cached = await fetchCachedItemById(id).catch(() => null);
      if (cached) {
        hasAnyPreview = true;
        setActiveErrorPage(null);
        setActiveTitle(cached);
      }

      try {
        const fetched =
          source === 'partner'
            ? await fetchPartnerTitle(id)
            : source === 'vibix'
              ? await fetchVibixItem(id)
              : await fetchMetadataItem(id);
        if (fetched) {
          setActiveErrorPage(null);
          setActiveTitle(fetched);
          syncItemsToCatalogCache([fetched]);
        } else if (!hasAnyPreview) {
          setActiveTitle(null);
          setActiveErrorPage('404');
        }
      } catch {
        if (!hasAnyPreview) {
          setActiveTitle(null);
          setActiveErrorPage(navigator.onLine ? '404' : 'offline');
        }
      }
    },
    []
  );

  useEffect(() => {
    const syncRoute = () => {
      const route = parseHashRoute();
      setActiveInfoPage(route.infoPage);
      setActiveAdminPage(route.admin);
      setUnsubscribeToken(route.unsubscribeToken);
      setActiveErrorPage(route.errorPage);
      if (route.watch) {
        void restoreWatchFromHash(route.watch.source, route.watch.id);
      } else {
        setActiveTitle(null);
      }
      window.scrollTo({top: 0, behavior: 'auto'});
    };
    syncRoute();
    window.addEventListener('hashchange', syncRoute);
    return () => window.removeEventListener('hashchange', syncRoute);
  }, [restoreWatchFromHash]);

  const clearHash = () => {
    const pathname = window.location.pathname;
    if (window.location.hash || (pathname !== '/' && pathname !== '/index.html')) {
      window.history.pushState(null, '', '/' + window.location.search);
    }
  };

  const openInfoPage = (id: InfoPageId) => {
    setMenuOpen(false);
    setActiveTitle(null);
    setActiveAdminPage(false);
    setUnsubscribeToken(null);
    setActiveErrorPage(null);
    setActiveInfoPage(id);
    window.location.hash = `#/${id}`;
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const openWatchPage = (
    item: CatalogTitle,
    resume?: {season?: number; episode?: number}
  ) => {
    setMenuOpen(false);
    setActiveInfoPage(null);
    setActiveAdminPage(false);
    setUnsubscribeToken(null);
    setActiveErrorPage(null);
    setActiveResume(resume ?? {});
    setActiveTitle(item);
    window.location.hash = `#/watch/${item.source}/${encodeURIComponent(item.id)}`;
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const resumeHistoryItem = (entry: WatchHistoryItem) => {
    openWatchPage(
      {
        id: entry.id,
        source: entry.source,
        mediaType: entry.mediaType,
        title: entry.title,
        year: entry.year,
        rating: null,
        runtime: null,
        countries: [],
        genres: [],
        cast: [],
        description: '',
        posterUrl: entry.posterUrl,
        backdropUrl: null,
        kpId: entry.kpId,
        imdbId: entry.imdbId,
        altPlayer: null,
        seasons: [],
        voiceovers: [],
      },
      {season: entry.season, episode: entry.episode}
    );
  };

  const leaveOverlayPages = (afterLeave?: () => void) => {
    clearHash();
    setActiveInfoPage(null);
    setActiveAdminPage(false);
    setUnsubscribeToken(null);
    setActiveErrorPage(null);
    setActiveTitle(null);
    if (afterLeave) {
      window.setTimeout(afterLeave, 40);
    }
  };

  const toggleSaveItem = (item: CatalogTitle) => {
    const exists = savedItemsRef.current.some((s) => s.id === item.id);
    setSavedItems((prev) =>
      exists ? prev.filter((s) => s.id !== item.id) : [item, ...prev]
    );
    const currentUser = userRef.current;
    if (currentUser) {
      if (exists) {
        void deleteUserFavorite(currentUser.id, item.id);
      } else {
        void upsertUserFavorite(currentUser.id, item);
      }
    }
  };

  const recordHistory = useCallback(
    (item: CatalogTitle, season?: number, episode?: number) => {
      const nextEntry: WatchHistoryItem = {
        id: item.id,
        source: item.source,
        mediaType: item.mediaType,
        title: item.title,
        year: item.year,
        posterUrl: item.posterUrl,
        kpId: item.kpId,
        imdbId: item.imdbId,
        season,
        episode,
        watchedAt: Date.now(),
      };
      setWatchHistory((prev) => {
        const filtered = prev.filter((h) => h.id !== item.id);
        return [nextEntry, ...filtered].slice(0, MAX_HISTORY_ITEMS);
      });
      const currentUser = userRef.current;
      if (currentUser) {
        void upsertUserWatchHistory(currentUser.id, nextEntry);
      }
    },
    []
  );

  const scrollToCatalog = () => {
    leaveOverlayPages(() => {
      catalogRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'});
    });
  };

  const scrollToGenres = () => {
    leaveOverlayPages(() => {
      genresRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'});
    });
  };

  const resetToHome = () => {
    setSearchInput('');
    setDebouncedQuery('');
    setActiveGenre(null);
    setMediaFilter('all');
    setMenuOpen(false);
    leaveOverlayPages(() => {
      window.scrollTo({top: 0, behavior: 'smooth'});
    });
  };

  const scrollGenresRow = (direction: 'left' | 'right') => {
    genreScrollRef.current?.scrollBy({
      left: direction === 'left' ? -320 : 320,
      behavior: 'smooth',
    });
  };

  const handleGenreClick = (id: GenreId) => {
    if (id === 'series') {
      setActiveGenre(null);
      setSearchInput('');
      setDebouncedQuery('');
      setMediaFilter('tv');
    } else {
      setSearchInput('');
      setDebouncedQuery('');
      setMediaFilter('all');
      setActiveGenre((prev) => (prev === id ? null : id));
    }
    window.setTimeout(() => {
      catalogRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'});
    }, 40);
  };

  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    if (
      value.trim().length > 0 &&
      (activeInfoPage ||
        activeTitle ||
        activeAdminPage ||
        unsubscribeToken !== null ||
        activeErrorPage !== null)
    ) {
      leaveOverlayPages();
    }
    if (value.trim().length >= 2) {
      setActiveGenre(null);
      if (mediaFilter === 'saved') setMediaFilter('all');
    }
  };

  const isSearchMode = activeQueryString.length >= 2 && mediaFilter !== 'saved';
  const displayedItems = (() => {
    if (mediaFilter === 'saved') return savedItems;
    if (isSearchMode) {
      if (mediaFilter === 'movie') {
        return searchResults.filter((i) => i.mediaType === 'movie');
      }
      if (mediaFilter === 'tv') {
        return searchResults.filter((i) => i.mediaType === 'tv');
      }
      if (mediaFilter === 'releases') {
        return searchResults.filter((i) => i.source === 'partner');
      }
      return searchResults;
    }
    return trendingItems;
  })();

  const isLoadingGrid = isSearchMode ? searchLoading : mediaFilter === 'saved' ? false : trendingLoading;
  const gridError = isSearchMode ? searchError : mediaFilter === 'saved' ? null : trendingError;

  const canLoadMore =
    !isSearchMode &&
    mediaFilter !== 'saved' &&
    (feedMode === 'releases' || feedMode === 'anime'
      ? partnerHasMore
      : trendingPage < trendingTotalPages);

  const activeGenreName = activeGenre
    ? GENRES.find((g) => g.id === activeGenre)?.name
    : null;

  const catalogHeading =
    mediaFilter === 'saved'
      ? 'Избранное'
      : debouncedQuery.length >= 2
        ? `Поиск: «${debouncedQuery}»`
        : activeGenreName
          ? activeGenreName
          : mediaFilter === 'releases'
            ? 'Наши релизы'
            : mediaFilter === 'anime'
              ? 'Аниме'
              : mediaFilter === 'tv'
                ? 'Сериалы в тренде'
                : mediaFilter === 'movie'
                  ? 'Фильмы в тренде'
                  : 'В тренде';

  const savedIdSet = new Set(savedItems.map((i) => i.id));

  return (
    <div className="min-h-screen bg-[#0F0F0F] text-[#F5F5F5]">
      {/* Pure neutral header */}
      <header className="sticky top-0 z-30 bg-[#0F0F0F]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1280px] items-center gap-4 px-5 py-4 sm:gap-7 sm:px-8">
          <BrandLogo onClick={resetToHome} />

          {/* Desktop live search bar */}
          <div className="relative hidden flex-1 md:flex md:max-w-[560px]">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#9A9A9A]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Поиск по базе фильмов и сериалов..."
              className="h-11 w-full rounded-full border border-white/[0.07] bg-[#1F1F1F] pl-11 pr-10 text-[14.5px] text-[#F5F5F5] placeholder:text-[#858585] transition-colors focus:border-[#FFE01B]/70 focus:bg-[#262626] focus:outline-none"
              aria-label="Поиск по каталогу"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setDebouncedQuery('');
                }}
                className="absolute right-3 top-1/2 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[#9A9A9A] transition-colors hover:bg-white/10 hover:text-white"
                aria-label="Очистить поиск"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-2.5">
            {user ? (
              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                className="flex h-11 cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-2xl bg-[#1F1F1F] px-4 font-display text-[14px] font-semibold text-[#F5F5F5] transition-colors hover:bg-[#2B2B2B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE01B]"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#FFE01B] text-xs font-bold text-[#0F0F0F]">
                  {user.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="hidden max-w-[120px] truncate sm:inline">
                  {user.name}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="h-11 cursor-pointer whitespace-nowrap rounded-2xl bg-[#FFE01B] px-6 font-display text-[14.5px] font-bold text-[#0F0F0F] transition-colors duration-150 hover:bg-[#FFEB47] focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                Войти
              </button>
            )}

            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-2xl border border-white/[0.07] bg-[#1D1D1D] text-[#F5F5F5] transition-colors hover:bg-[#292929] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE01B]"
              aria-label="Открыть меню"
            >
              <Menu className="h-[19px] w-[19px]" />
            </button>
          </div>
        </div>

        {/* Mobile live search bar */}
        <div className="px-5 pb-3 md:hidden">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9A9A9A]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Поиск фильма или сериала..."
              className="h-11 w-full rounded-full border border-white/[0.07] bg-[#1F1F1F] pl-10 pr-10 text-sm text-[#F5F5F5] placeholder:text-[#858585] focus:border-[#FFE01B]/70 focus:outline-none"
              aria-label="Поиск по каталогу"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setDebouncedQuery('');
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9A9A9A]"
                aria-label="Очистить поиск"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main content switcher: Error Page | Legal Page | Unsubscribe | Admin | Watch Page | Live Catalog */}
      {activeErrorPage ? (
        <main className="min-h-[65vh]">
          <ErrorPage
            code={activeErrorPage}
            onBack={resetToHome}
            onPrimaryAction={
              activeErrorPage === '401' ? () => setAuthOpen(true) : undefined
            }
            primaryLabel={
              activeErrorPage === '401' ? 'Войти по почте' : undefined
            }
            onRetry={
              activeErrorPage === '500' ||
              activeErrorPage === '503' ||
              activeErrorPage === 'offline'
                ? () => window.location.reload()
                : undefined
            }
            onContact={() => openInfoPage('contacts')}
          />
        </main>
      ) : activeInfoPage ? (
        <main className="min-h-[65vh]">
          <InfoPageView
            pageId={activeInfoPage}
            onBackToCatalog={resetToHome}
          />
        </main>
      ) : unsubscribeToken !== null ? (
        <main className="min-h-[65vh]">
          <UnsubscribePage
            token={unsubscribeToken}
            onBack={resetToHome}
          />
        </main>
      ) : activeAdminPage ? (
        <main className="min-h-[65vh]">
          <NewsletterAdminPage
            userEmail={user?.email ?? null}
            onBack={resetToHome}
            onOpenAuth={() => setAuthOpen(true)}
          />
        </main>
      ) : activeTitle ? (
        <main className="min-h-[65vh]">
          <TitleWatchPage
            initialItem={activeTitle}
            isSaved={savedIdSet.has(activeTitle.id)}
            savedIdSet={savedIdSet}
            initialSeason={activeResume.season}
            initialEpisode={activeResume.episode}
            onBack={() => leaveOverlayPages()}
            onOpenTitle={(t) => openWatchPage(t)}
            onToggleSave={toggleSaveItem}
            onRecordHistory={recordHistory}
          />
        </main>
      ) : (
        <main className="mx-auto max-w-[1280px] px-5 pb-16 sm:px-8">
          <h1 className="sr-only">Кино Плюс — онлайн-кинотеатр</h1>

          {/* Single-row horizontal swipeable Genres */}
          <section ref={genresRef} className="mt-4 scroll-mt-24">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-[24px] font-bold tracking-tight text-[#F5F5F5] sm:text-[28px]">
                Жанры
              </h2>

              <div className="hidden items-center gap-2 sm:flex">
                <button
                  type="button"
                  onClick={() => scrollGenresRow('left')}
                  aria-label="Прокрутить жанры влево"
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-white/[0.08] bg-[#1A1A1A] text-[#F5F5F5] transition-colors hover:bg-[#262626] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE01B]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollGenresRow('right')}
                  aria-label="Прокрутить жанры вправо"
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-white/[0.08] bg-[#1A1A1A] text-[#F5F5F5] transition-colors hover:bg-[#262626] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE01B]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div
              ref={genreScrollRef}
              className="no-scrollbar -mx-5 mt-3 flex snap-x snap-mandatory flex-nowrap gap-3.5 overflow-x-auto px-5 py-1.5 scroll-pl-5 sm:mx-0 sm:px-1 sm:scroll-pl-1"
            >
              {GENRES.map((genre) => {
                const isSelected =
                  activeGenre === genre.id ||
                  (genre.id === 'series' && mediaFilter === 'tv' && !activeGenre);
                return (
                  <button
                    key={genre.id}
                    type="button"
                    onClick={() => handleGenreClick(genre.id)}
                    style={{
                      backgroundColor: genre.bgColor,
                      color: genre.textColor,
                    }}
                    className={`group relative flex h-[106px] w-[236px] shrink-0 snap-start cursor-pointer flex-col justify-between overflow-hidden rounded-[22px] p-5 text-left transition-transform duration-150 hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-white sm:h-[112px] sm:w-[272px] lg:w-[292px] ${
                      isSelected
                        ? 'ring-2 ring-white ring-offset-2 ring-offset-[#0F0F0F]'
                        : ''
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -right-6 -top-6 h-28 w-28 rotate-12 rounded-3xl"
                      style={{backgroundColor: genre.accentShapeColor}}
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute right-6 top-8 h-12 w-12 -rotate-12 rounded-xl"
                      style={{backgroundColor: genre.accentShapeColor}}
                    />

                    <div className="relative z-10 flex items-center justify-between">
                      <span className="font-display text-[21px] font-extrabold tracking-tight">
                        {genre.name}
                      </span>
                    </div>

                    <div className="relative z-10 flex items-center justify-between text-[13.5px] font-medium opacity-80">
                      <span>{genre.subtitle}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Watch History row (persisted in localStorage) */}
          {watchHistory.length > 0 && !isSearchMode && mediaFilter !== 'saved' && (
            <section className="mt-10" aria-label="История просмотров">
              <div className="flex items-center justify-between gap-4">
                <h2 className="font-display inline-flex items-center gap-2 text-[20px] font-bold tracking-tight text-[#F5F5F5] sm:text-[22px]">
                  <Clock className="h-5 w-5 text-[#FFE01B]" aria-hidden="true" />
                  Вы смотрели
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setWatchHistory([]);
                    if (user) {
                      void clearUserWatchHistory(user.id);
                    }
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap text-xs text-[#8A8A8A] transition-colors hover:text-[#F5F5F5]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Очистить
                </button>
              </div>

              <div className="no-scrollbar -mx-5 mt-3.5 flex snap-x snap-mandatory flex-nowrap gap-3.5 overflow-x-auto px-5 pb-1 sm:mx-0 sm:px-0">
                {watchHistory.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => resumeHistoryItem(entry)}
                    className="group flex w-[220px] shrink-0 snap-start cursor-pointer items-center gap-3 rounded-2xl border border-white/[0.07] bg-[#1A1A1A] p-2.5 text-left transition-colors hover:bg-[#242424] sm:w-[250px]"
                  >
                    <div className="h-16 w-11 shrink-0 overflow-hidden rounded-lg bg-[#111111]">
                      {entry.posterUrl && (
                        <img
                          src={entry.posterUrl}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-display truncate text-sm font-semibold text-[#F5F5F5] group-hover:text-[#FFE01B]">
                        {entry.title}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-[#9A9A9A] tabular-nums">
                        {entry.mediaType === 'tv' && entry.season && entry.episode
                          ? `${entry.season} сезон · ${entry.episode} серия`
                          : entry.year
                            ? `${entry.year} · ${entry.mediaType === 'tv' ? 'Сериал' : 'Фильм'}`
                            : entry.mediaType === 'tv'
                              ? 'Сериал'
                              : 'Фильм'}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Main Live Catalog / Trends / Search Results */}
          <section ref={catalogRef} className="mt-10 scroll-mt-24">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-baseline gap-3">
                <h2 className="font-display text-[24px] font-bold tracking-tight text-[#F5F5F5] sm:text-[28px]">
                  {catalogHeading}
                </h2>
                {(activeGenre || debouncedQuery) && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveGenre(null);
                      setSearchInput('');
                      setDebouncedQuery('');
                    }}
                    className="cursor-pointer whitespace-nowrap text-sm text-[#9A9A9A] transition-colors hover:text-[#FFE01B]"
                  >
                    Сбросить
                  </button>
                )}
              </div>

              <div
                className="no-scrollbar flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-2xl border border-white/[0.07] bg-[#1A1A1A] p-1"
                role="tablist"
                aria-label="Фильтр каталога"
              >
                {(
                  [
                    {id: 'all', label: 'Тренды'},
                    {id: 'movie', label: 'Фильмы'},
                    {id: 'tv', label: 'Сериалы'},
                    {id: 'releases', label: 'Наши релизы'},
                    {id: 'anime', label: 'Аниме'},
                    {id: 'saved', label: `Избранное (${savedItems.length})`},
                  ] as const
                ).map((tab) => {
                  const active = mediaFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setMediaFilter(tab.id)}
                      className={`cursor-pointer whitespace-nowrap rounded-xl px-3.5 py-2 text-[13.5px] font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE01B] ${
                        active
                          ? 'bg-[#FFE01B] font-semibold text-[#0F0F0F]'
                          : 'text-[#9A9A9A] hover:text-[#F5F5F5]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {gridError || (!isOnline && displayedItems.length === 0 && !isLoadingGrid) ? (
              <div className="mt-8">
                <ErrorPage
                  code={!isOnline ? 'offline' : '503'}
                  compact
                  title={!isOnline ? undefined : 'Не удалось загрузить каталог'}
                  description={!isOnline ? undefined : gridError ?? undefined}
                  onRetry={() => {
                    if (isSearchMode) {
                      setSearchReloadToken((n) => n + 1);
                    } else {
                      setTrendingReloadToken((n) => n + 1);
                    }
                  }}
                />
              </div>
            ) : isLoadingGrid ? (
              <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-5">
                {Array.from({length: 10}).map((_, idx) => (
                  <div key={idx} className="animate-pulse">
                    <div className="aspect-[2/3] w-full rounded-[20px] bg-[#1F1F1F]" />
                    <div className="mt-3 h-4 w-3/4 rounded bg-[#1F1F1F]" />
                    <div className="mt-1.5 h-3 w-1/2 rounded bg-[#1A1A1A]" />
                  </div>
                ))}
              </div>
            ) : displayedItems.length === 0 ? (
              <div className="mt-8 flex flex-col items-center justify-center rounded-[24px] border border-white/[0.07] bg-[#1A1A1A] px-6 py-16 text-center">
                <p className="font-display text-lg font-semibold text-[#F5F5F5]">
                  {mediaFilter === 'saved'
                    ? 'В избранном пока пусто'
                    : 'Ничего не нашлось'}
                </p>
                <p className="mt-1.5 text-sm text-[#9A9A9A]">
                  {mediaFilter === 'saved'
                    ? 'Нажмите на значок закладки на любом фильме, чтобы вернуться к нему позже.'
                    : 'Попробуйте изменить запрос или сбросить выбранный жанр.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setDebouncedQuery('');
                    setActiveGenre(null);
                    setMediaFilter('all');
                  }}
                  className="mt-6 cursor-pointer rounded-2xl bg-[#2A2A2A] px-5 py-2.5 text-sm font-medium text-[#F5F5F5] transition-colors hover:bg-[#363636]"
                >
                  Показать тренды
                </button>
              </div>
            ) : (
              <>
                <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-5">
                  {displayedItems.map((item) => (
                    <CatalogPosterCard
                      key={`${item.source}-${item.id}`}
                      item={item}
                      isSaved={savedIdSet.has(item.id)}
                      onOpen={(t) => openWatchPage(t)}
                      onToggleSave={toggleSaveItem}
                    />
                  ))}
                </div>

                {canLoadMore && (
                  <div className="mt-10 flex justify-center">
                    <button
                      type="button"
                      onClick={handleLoadMoreTrending}
                      disabled={trendingLoadingMore}
                      className="cursor-pointer rounded-2xl border border-white/[0.08] bg-[#1A1A1A] px-8 py-3.5 font-display text-sm font-semibold text-[#F5F5F5] transition-colors hover:bg-[#262626] disabled:opacity-60"
                    >
                      {trendingLoadingMore ? 'Загружаем...' : 'Загрузить ещё'}
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        </main>
      )}

      <SiteFooter
        onHome={resetToHome}
        onGenres={scrollToGenres}
        onCatalog={scrollToCatalog}
        onSaved={() => {
          setMediaFilter('saved');
          setActiveGenre(null);
          scrollToCatalog();
        }}
        onOpenPage={openInfoPage}
      />

      {/* Slide-over navigation menu drawer */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-black/65 backdrop-blur-xs"
          onClick={() => setMenuOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Меню навигации"
        >
          <div
            className="flex h-full w-full max-w-xs flex-col border-l border-white/[0.08] bg-[#161616] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="font-display text-lg font-bold text-[#F5F5F5]">
                Меню
              </span>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl bg-[#242424] text-[#F5F5F5] hover:bg-[#303030]"
                aria-label="Закрыть меню"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {user && (
              <div className="mt-6 flex items-center gap-3 rounded-2xl bg-[#222222] p-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FFE01B] font-display text-sm font-bold text-[#0F0F0F]">
                  {user.name.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#F5F5F5]">
                    {user.name}
                  </p>
                  <p className="truncate text-xs text-[#9A9A9A]">{user.email}</p>
                </div>
              </div>
            )}

            <nav className="mt-6 flex flex-col gap-1.5">
              <button
                type="button"
                onClick={resetToHome}
                className="cursor-pointer rounded-xl px-3.5 py-2.5 text-left text-[15px] font-medium text-[#E6E6E6] transition-colors hover:bg-[#242424]"
              >
                Главная
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  scrollToGenres();
                }}
                className="cursor-pointer rounded-xl px-3.5 py-2.5 text-left text-[15px] font-medium text-[#E6E6E6] transition-colors hover:bg-[#242424]"
              >
                Жанры
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setMediaFilter('movie');
                  setActiveGenre(null);
                  setSearchInput('');
                  setDebouncedQuery('');
                  scrollToCatalog();
                }}
                className="cursor-pointer rounded-xl px-3.5 py-2.5 text-left text-[15px] font-medium text-[#E6E6E6] transition-colors hover:bg-[#242424]"
              >
                Фильмы
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setMediaFilter('tv');
                  setActiveGenre(null);
                  setSearchInput('');
                  setDebouncedQuery('');
                  scrollToCatalog();
                }}
                className="cursor-pointer rounded-xl px-3.5 py-2.5 text-left text-[15px] font-medium text-[#E6E6E6] transition-colors hover:bg-[#242424]"
              >
                Сериалы
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setMediaFilter('releases');
                  setActiveGenre(null);
                  setSearchInput('');
                  setDebouncedQuery('');
                  scrollToCatalog();
                }}
                className="cursor-pointer rounded-xl px-3.5 py-2.5 text-left text-[15px] font-medium text-[#E6E6E6] transition-colors hover:bg-[#242424]"
              >
                Наши релизы
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setMediaFilter('anime');
                  setActiveGenre(null);
                  setSearchInput('');
                  setDebouncedQuery('');
                  scrollToCatalog();
                }}
                className="cursor-pointer rounded-xl px-3.5 py-2.5 text-left text-[15px] font-medium text-[#E6E6E6] transition-colors hover:bg-[#242424]"
              >
                Аниме
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setMediaFilter('saved');
                  setActiveGenre(null);
                  scrollToCatalog();
                }}
                className="flex cursor-pointer items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-[15px] font-medium text-[#E6E6E6] transition-colors hover:bg-[#242424]"
              >
                <span>Избранное</span>
                <span className="text-sm text-[#9A9A9A] tabular-nums">
                  {savedItems.length}
                </span>
              </button>
            </nav>

            <div className="mt-auto pt-6">
              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    syncedUserIdRef.current = null;
                    setUser(null);
                    setMenuOpen(false);
                    void supabase?.auth.signOut();
                  }}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#242424] px-4 py-3 text-sm font-medium text-[#E6E6E6] transition-colors hover:bg-[#303030]"
                >
                  <LogOut className="h-4 w-4" />
                  Выйти
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setAuthOpen(true);
                  }}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#FFE01B] px-4 py-3 font-display text-sm font-bold text-[#0F0F0F] transition-colors hover:bg-[#FFEB47]"
                >
                  <User className="h-4 w-4" />
                  Войти в аккаунт
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Sign in modal */}
      <AuthModal
        isOpen={authOpen}
        onClose={() => setAuthOpen(false)}
      />
    </div>
  );
}
