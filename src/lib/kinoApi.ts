const API_BASE = 'https://ikino.plus/api';

export type TitleSource = 'partner' | 'vibix' | 'metadata';

export interface AltPlayerData {
  provider?: string;
  publisher_id?: string | number | null;
  data_type?: string | null;
  data_id?: string | number | null;
  embed_type?: string | null;
  embed_id?: string | number | null;
  vibix_id?: string | number | null;
  iframe_url?: string | null;
  quality?: string | null;
  kp_id?: number | string | null;
  imdb_id?: string | null;
}

export interface AudioTrack {
  label: string;
  url: string;
}

export interface EpisodeStreamEntry {
  episode: number;
  title?: string;
  url: string | null;
  audioTracks: AudioTrack[];
}

export interface SeasonEntry {
  season: number;
  episodes: number[];
  episodeItems?: EpisodeStreamEntry[];
}

export interface CatalogTitle {
  id: string;
  source: TitleSource;
  mediaType: 'movie' | 'tv';
  isAnime?: boolean;
  title: string;
  originalTitle?: string;
  year: number | null;
  rating: string | null;
  runtime: string | null;
  countries: string[];
  genres: string[];
  cast: string[];
  director?: string | null;
  ageRating?: string | null;
  description: string;
  posterUrl: string | null;
  backdropUrl: string | null;
  kpId: string | null;
  imdbId: string | null;
  altPlayer: AltPlayerData | null;
  seasons: SeasonEntry[];
  voiceovers: string[];
  streamUrl?: string | null;
  audioTracks?: AudioTrack[];
}

export interface WatchHistoryItem {
  id: string;
  source: TitleSource;
  mediaType: 'movie' | 'tv';
  title: string;
  year: number | null;
  posterUrl: string | null;
  kpId: string | null;
  imdbId: string | null;
  season?: number;
  episode?: number;
  watchedAt: number;
}

export interface PartnerPageResult {
  items: CatalogTitle[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

/**
 * Strictly allow only http: and https: URLs from untrusted API responses.
 */
export function sanitizeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function normalizeAudioTracks(raw: unknown): AudioTrack[] {
  if (!Array.isArray(raw)) return [];
  const tracks: AudioTrack[] = [];
  for (let i = 0; i < raw.length; i++) {
    const entry = raw[i];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const url = sanitizeHttpUrl(obj.url ?? obj.stream_url ?? obj.src);
    if (!url) continue;
    const label = String(
      obj.label ?? obj.title ?? obj.name ?? obj.voiceover ?? `Озвучка ${i + 1}`
    ).trim();
    tracks.push({label: label || `Озвучка ${i + 1}`, url});
  }
  return tracks;
}

export function normalizeSeasons(raw: unknown): SeasonEntry[] {
  if (!raw) return [];
  const result: SeasonEntry[] = [];

  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (!entry || typeof entry !== 'object') continue;
      const obj = entry as Record<string, unknown>;
      const seasonNum = Number(obj.season ?? obj.season_number ?? obj.number ?? 1);
      if (!Number.isFinite(seasonNum) || seasonNum <= 0) continue;

      const episodeItems: EpisodeStreamEntry[] = [];
      let episodes: number[] = [];

      if (Array.isArray(obj.episodes)) {
        obj.episodes.forEach((ep, idx) => {
          if (typeof ep === 'number' && Number.isFinite(ep) && ep > 0) {
            episodes.push(ep);
          } else if (typeof ep === 'string') {
            const parsed = Number.parseInt(ep, 10);
            if (Number.isFinite(parsed) && parsed > 0) episodes.push(parsed);
          } else if (ep && typeof ep === 'object') {
            const epObj = ep as Record<string, unknown>;
            const epNumRaw = Number(
              epObj.episode ?? epObj.episode_number ?? epObj.number ?? epObj.ep ?? idx + 1
            );
            const epNum = Number.isFinite(epNumRaw) && epNumRaw > 0 ? epNumRaw : idx + 1;
            episodes.push(epNum);

            const url = sanitizeHttpUrl(epObj.url ?? epObj.stream_url ?? epObj.video_url);
            const audioTracks = normalizeAudioTracks(epObj.audio_tracks ?? epObj.tracks);
            if (url || audioTracks.length > 0) {
              episodeItems.push({
                episode: epNum,
                title:
                  typeof epObj.title === 'string' && epObj.title.trim()
                    ? epObj.title.trim()
                    : typeof epObj.name === 'string' && epObj.name.trim()
                      ? epObj.name.trim()
                      : undefined,
                url: url ?? audioTracks[0]?.url ?? null,
                audioTracks,
              });
            }
          }
        });
      } else if (typeof obj.episode_count === 'number' && obj.episode_count > 0) {
        const count = Math.min(300, Math.floor(obj.episode_count));
        episodes = Array.from({length: count}, (_, i) => i + 1);
      } else if (typeof obj.episodes === 'number' && obj.episodes > 0) {
        const count = Math.min(300, Math.floor(obj.episodes));
        episodes = Array.from({length: count}, (_, i) => i + 1);
      }

      if (episodes.length > 0) {
        const uniqueSorted = Array.from(new Set(episodes)).sort((a, b) => a - b);
        const dedupedItems = Array.from(
          new Map(episodeItems.map((item) => [item.episode, item])).values()
        ).sort((a, b) => a.episode - b.episode);

        result.push({
          season: seasonNum,
          episodes: uniqueSorted,
          ...(dedupedItems.length > 0 ? {episodeItems: dedupedItems} : {}),
        });
      }
    }
  } else if (typeof raw === 'object') {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      const seasonNum = Number.parseInt(k, 10);
      if (!Number.isFinite(seasonNum) || seasonNum <= 0) continue;
      if (Array.isArray(v)) {
        const eps = v
          .map((n) => Number(n))
          .filter((n) => Number.isFinite(n) && n > 0)
          .sort((a, b) => a - b);
        if (eps.length > 0) result.push({season: seasonNum, episodes: eps});
      } else if (typeof v === 'number' && v > 0) {
        const count = Math.min(300, Math.floor(v));
        result.push({
          season: seasonNum,
          episodes: Array.from({length: count}, (_, i) => i + 1),
        });
      }
    }
  }

  return result.sort((a, b) => a.season - b.season);
}

function formatRating(raw: unknown): string | null {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return null;
  return num.toFixed(1);
}

function formatRuntime(raw: unknown): string | null {
  const mins = Number(raw);
  if (!Number.isFinite(mins) || mins <= 0) return null;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h} ч ${m} мин` : `${m} мин`;
}

function cleanId(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  return s ? s : null;
}

function normalizeStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      if (typeof item === 'string') return item.trim();
      if (item && typeof item === 'object' && 'name' in item) {
        return String((item as Record<string, unknown>).name ?? '').trim();
      }
      return '';
    })
    .filter(Boolean);
}

function sanitizeAltPlayer(raw: unknown): AltPlayerData | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  return {
    ...(obj as AltPlayerData),
    iframe_url: sanitizeHttpUrl(obj.iframe_url),
  };
}

export function hasStreamPlayer(item: CatalogTitle): boolean {
  if (item.streamUrl || (item.audioTracks && item.audioTracks.length > 0)) {
    return true;
  }
  return item.seasons.some((s) =>
    Boolean(s.episodeItems?.some((ep) => Boolean(ep.url) || ep.audioTracks.length > 0))
  );
}

export function normalizePartnerItem(
  raw: Record<string, unknown>,
  forceAnime = false
): CatalogTitle {
  const rawType = String(raw.media_type ?? raw.type ?? '').toLowerCase();
  const seasons = normalizeSeasons(raw.seasons);
  const totalEpisodes = seasons.reduce((sum, s) => sum + s.episodes.length, 0);
  const isAnime =
    forceAnime ||
    rawType.includes('anime') ||
    rawType.includes('аниме') ||
    Boolean(raw.is_anime);

  const isTv =
    rawType.includes('series') ||
    rawType.includes('сериал') ||
    rawType === 'tv' ||
    seasons.length > 1 ||
    totalEpisodes > 1 ||
    (isAnime && seasons.length > 0 && rawType !== 'movie' && rawType !== 'film');

  const kpRaw = cleanId(raw.kp_id);
  const kpId = kpRaw && /^\d+$/.test(kpRaw) ? kpRaw : null;
  const imdbRaw = cleanId(raw.imdb_id);
  const imdbId = imdbRaw && /^tt\d+$/.test(imdbRaw) ? imdbRaw : null;

  const rawId =
    cleanId(raw.bot_id ?? raw.id ?? raw.code ?? raw.kino_id) ??
    (kpId ? `kp-${kpId}` : `pt-${Math.random().toString(36).slice(2, 8)}`);

  const rating =
    formatRating(raw.rating_kp) ??
    formatRating(raw.rating_imdb) ??
    formatRating(raw.rating_tmdb) ??
    formatRating(raw.rating);

  const yearNum = Number(raw.year);
  const releaseYear =
    !Number.isFinite(yearNum) && typeof raw.release_date === 'string'
      ? Number.parseInt(raw.release_date.slice(0, 4), 10)
      : yearNum;

  const topStreamUrl = sanitizeHttpUrl(raw.stream_url ?? raw.video_url ?? raw.url);
  const topAudioTracks = normalizeAudioTracks(raw.audio_tracks);

  const voiceovers = new Set<string>(
    normalizeStringArray(raw.voiceovers ?? raw.languages)
  );
  for (const s of seasons) {
    for (const ep of s.episodeItems ?? []) {
      for (const tr of ep.audioTracks) {
        if (tr.label) voiceovers.add(tr.label);
      }
    }
  }
  for (const tr of topAudioTracks) {
    if (tr.label) voiceovers.add(tr.label);
  }

  return {
    id: rawId,
    source: 'partner',
    mediaType: isTv ? 'tv' : 'movie',
    isAnime,
    title: String(
      raw.title_ru ?? raw.title ?? raw.name_ru ?? raw.name ?? raw.original_title ?? 'Без названия'
    ).trim(),
    originalTitle: raw.original_title
      ? String(raw.original_title).trim()
      : raw.title_en
        ? String(raw.title_en).trim()
        : undefined,
    year: Number.isFinite(releaseYear) && releaseYear > 1890 ? releaseYear : null,
    rating,
    runtime: formatRuntime(raw.runtime ?? raw.duration),
    countries: normalizeStringArray(raw.countries),
    genres: normalizeStringArray(raw.genres),
    cast: normalizeStringArray(raw.cast).slice(0, 12),
    director: raw.director ? String(raw.director).trim() : null,
    ageRating: raw.age_rating ? `${String(raw.age_rating).replace(/\+$/, '')}+` : null,
    description: String(raw.description ?? raw.overview ?? '').trim(),
    posterUrl: sanitizeHttpUrl(raw.poster_url ?? raw.poster),
    backdropUrl: sanitizeHttpUrl(raw.backdrop_url ?? raw.backdrop),
    kpId,
    imdbId,
    altPlayer: sanitizeAltPlayer(raw.alt_player),
    seasons,
    voiceovers: Array.from(voiceovers),
    streamUrl: topStreamUrl,
    audioTracks: topAudioTracks.length > 0 ? topAudioTracks : undefined,
  };
}

export function normalizeVibixItem(raw: Record<string, unknown>): CatalogTitle {
  const rawType = String(raw.type ?? raw.tmdb_type ?? '').toLowerCase();
  const isTv =
    rawType.includes('сериал') ||
    rawType.includes('tv') ||
    rawType.includes('series') ||
    (rawType.includes('аниме') && Array.isArray(raw.seasons) && raw.seasons.length > 0);

  const kpRaw = cleanId(raw.kp_id);
  const kpId = kpRaw && /^\d+$/.test(kpRaw) ? kpRaw : null;
  const imdbRaw = cleanId(raw.imdb_id);
  const imdbId = imdbRaw && /^tt\d+$/.test(imdbRaw) ? imdbRaw : null;
  const rawId =
    cleanId(raw.bot_id ?? raw.code ?? raw.id) ??
    `vx-${kpId ?? Math.random().toString(36).slice(2, 8)}`;

  const rating =
    formatRating(raw.rating_kp) ??
    formatRating(raw.rating_imdb) ??
    formatRating(raw.rating_tmdb);

  const yearNum = Number(raw.year);
  const year = Number.isFinite(yearNum) && yearNum > 1890 ? yearNum : null;

  return {
    id: rawId,
    source: 'vibix',
    mediaType: isTv ? 'tv' : 'movie',
    title: String(raw.title ?? raw.title_ru ?? raw.original_title ?? 'Без названия').trim(),
    originalTitle: raw.original_title ? String(raw.original_title).trim() : undefined,
    year,
    rating,
    runtime: formatRuntime(raw.runtime),
    countries: normalizeStringArray(raw.countries),
    genres: normalizeStringArray(raw.genres),
    cast: normalizeStringArray(raw.cast).slice(0, 12),
    director: raw.director ? String(raw.director).trim() : null,
    ageRating: raw.age_rating ? `${String(raw.age_rating).replace(/\+$/, '')}+` : null,
    description: String(raw.description ?? raw.overview ?? '').trim(),
    posterUrl: sanitizeHttpUrl(raw.poster ?? raw.poster_url),
    backdropUrl: sanitizeHttpUrl(raw.backdrop ?? raw.backdrop_url),
    kpId,
    imdbId,
    altPlayer: sanitizeAltPlayer(raw.alt_player),
    seasons: normalizeSeasons(raw.seasons),
    voiceovers: normalizeStringArray(raw.voiceovers ?? raw.languages),
  };
}

export function normalizeMetadataItem(raw: Record<string, unknown>): CatalogTitle {
  const rawType = String(raw.media_type ?? raw.type ?? '').toLowerCase();
  const isTv = rawType === 'tv' || rawType.includes('series') || rawType.includes('сериал');

  const kpRaw = cleanId(raw.kp_id);
  const kpId = kpRaw && /^\d+$/.test(kpRaw) ? kpRaw : null;
  const imdbRaw = cleanId(raw.imdb_id);
  const imdbId = imdbRaw && /^tt\d+$/.test(imdbRaw) ? imdbRaw : null;
  const rawId =
    cleanId(raw.kino_id ?? raw.id) ??
    `md-${kpId ?? raw.tmdb_id ?? Math.random().toString(36).slice(2, 8)}`;

  const yearNum = Number(raw.year);
  const releaseYear =
    !Number.isFinite(yearNum) && typeof raw.release_date === 'string'
      ? Number.parseInt(raw.release_date.slice(0, 4), 10)
      : yearNum;

  return {
    id: rawId,
    source: 'metadata',
    mediaType: isTv ? 'tv' : 'movie',
    title: String(raw.title_ru ?? raw.title ?? raw.title_en ?? raw.original_title ?? 'Без названия').trim(),
    originalTitle: raw.original_title
      ? String(raw.original_title).trim()
      : raw.title_en
        ? String(raw.title_en).trim()
        : undefined,
    year: Number.isFinite(releaseYear) && releaseYear > 1890 ? releaseYear : null,
    rating: formatRating(raw.rating_kp ?? raw.rating_tmdb ?? raw.rating_imdb),
    runtime: formatRuntime(raw.runtime),
    countries: normalizeStringArray(raw.countries),
    genres: normalizeStringArray(raw.genres),
    cast: normalizeStringArray(raw.cast).slice(0, 12),
    director: raw.director ? String(raw.director).trim() : null,
    ageRating: raw.age_rating ? `${String(raw.age_rating).replace(/\+$/, '')}+` : null,
    description: String(raw.overview ?? raw.description ?? '').trim(),
    posterUrl: sanitizeHttpUrl(raw.poster_url ?? raw.poster),
    backdropUrl: sanitizeHttpUrl(raw.backdrop_url ?? raw.backdrop),
    kpId,
    imdbId,
    altPlayer: sanitizeAltPlayer(raw.alt_player),
    seasons: normalizeSeasons(raw.seasons),
    voiceovers: normalizeStringArray(raw.voiceovers),
  };
}

interface CacheEntry {
  data: unknown;
  expiresAt: number;
}

const DEFAULT_CACHE_TTL_MS = 5 * 60 * 1000;
const DETAIL_CACHE_TTL_MS = 15 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 10_000;
const MAX_CACHE_ENTRIES = 250;

const responseCache = new Map<string, CacheEntry>();
const inflightRequests = new Map<string, Promise<unknown>>();

function setCacheEntry(key: string, data: unknown, ttlMs: number): void {
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey) responseCache.delete(oldestKey);
  }
  responseCache.set(key, {data, expiresAt: Date.now() + ttlMs});
}

async function fetchJson<T>(
  url: string,
  _signal?: AbortSignal,
  ttlMs = DEFAULT_CACHE_TTL_MS
): Promise<T> {
  const now = Date.now();
  const cached = responseCache.get(url);
  if (cached && cached.expiresAt > now) {
    return cached.data as T;
  }

  const inflight = inflightRequests.get(url);
  if (inflight) {
    return inflight as Promise<T>;
  }

  const requestPromise = (async (): Promise<T> => {
    const timeoutController = new AbortController();
    const timer = window.setTimeout(() => timeoutController.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        method: 'GET',
        mode: 'cors',
        credentials: 'omit',
        signal: timeoutController.signal,
      });
      const text = await res.text();
      let data: unknown = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = null;
      }
      if (!res.ok) {
        const serverMsg =
          data && typeof data === 'object' && 'error' in data
            ? String((data as Record<string, unknown>).error)
            : '';
        throw new Error(serverMsg || `Ошибка загрузки (${res.status})`);
      }
      if (data === null) {
        throw new Error('Сервер вернул пустой или некорректный ответ');
      }
      setCacheEntry(url, data, ttlMs);
      return data as T;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new Error('Сервер отвечает слишком долго. Попробуйте ещё раз.');
      }
      throw err;
    } finally {
      window.clearTimeout(timer);
      inflightRequests.delete(url);
    }
  })();

  inflightRequests.set(url, requestPromise);
  return requestPromise;
}

export function buildTitleShareUrl(
  item: CatalogTitle,
  season?: number,
  episode?: number
): string {
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://corpkn.com';
  const base = `${origin}/#/watch/${item.source}/${encodeURIComponent(item.id)}`;
  if (
    item.mediaType === 'tv' &&
    typeof season === 'number' &&
    season > 0 &&
    typeof episode === 'number' &&
    episode > 0
  ) {
    return `${base}?s=${season}&e=${episode}`;
  }
  return base;
}

export function prefetchTitle(item: CatalogTitle): void {
  if (!item?.id) return;
  if (item.source === 'partner') {
    void fetchPartnerTitle(item.id).catch(() => undefined);
    return;
  }
  if (item.source === 'vibix') {
    void fetchVibixItem(item.id).catch(() => undefined);
  } else {
    void fetchMetadataItem(item.id).catch(() => undefined);
  }
  const lookupKey = item.kpId ?? item.imdbId;
  if (lookupKey) {
    void fetchPartnerTitle(lookupKey).catch(() => undefined);
  }
}

export async function fetchTrending(
  type: 'all' | 'movie' | 'tv' | 'site' = 'all',
  page = 1,
  signal?: AbortSignal
): Promise<{items: CatalogTitle[]; page: number; totalPages: number}> {
  const params = new URLSearchParams({type, page: String(page)});
  const data = await fetchJson<{
    items?: Record<string, unknown>[];
    page?: number;
    total_pages?: number;
  }>(`${API_BASE}/metadata/trending?${params.toString()}`, signal);

  const items = Array.isArray(data.items)
    ? data.items.map(normalizeMetadataItem)
    : [];

  return {
    items,
    page: typeof data.page === 'number' ? data.page : page,
    totalPages: typeof data.total_pages === 'number' ? data.total_pages : 1,
  };
}

// --- New Partner Endpoints (corpkn.com direct CORS, no API keys) ---

export async function fetchPartnerCatalog(
  options: {
    type?: 'all' | 'movie' | 'series' | 'anime';
    q?: string;
    limit?: number;
    offset?: number;
    includeVibix?: boolean;
  } = {},
  signal?: AbortSignal
): Promise<PartnerPageResult> {
  const params = new URLSearchParams({
    type: options.type ?? 'all',
    limit: String(options.limit ?? 60),
    offset: String(options.offset ?? 0),
  });
  if (options.q?.trim()) {
    params.set('q', options.q.trim());
  }
  if (options.includeVibix) {
    params.set('include_vibix', '1');
  }

  const data = await fetchJson<{
    items?: Record<string, unknown>[];
    total?: number;
    limit?: number;
    offset?: number;
    has_more?: boolean;
  }>(`${API_BASE}/partner/catalog?${params.toString()}`, signal);

  const items = Array.isArray(data.items)
    ? data.items.map((raw) => normalizePartnerItem(raw, options.type === 'anime'))
    : [];

  return {
    items,
    total: typeof data.total === 'number' ? data.total : items.length,
    limit: typeof data.limit === 'number' ? data.limit : options.limit ?? 60,
    offset: typeof data.offset === 'number' ? data.offset : options.offset ?? 0,
    hasMore: Boolean(data.has_more),
  };
}

export async function fetchPartnerAnime(
  options: {
    q?: string;
    limit?: number;
    offset?: number;
  } = {},
  signal?: AbortSignal
): Promise<PartnerPageResult> {
  const params = new URLSearchParams({
    limit: String(options.limit ?? 60),
    offset: String(options.offset ?? 0),
  });
  if (options.q?.trim()) {
    params.set('q', options.q.trim());
  }

  const data = await fetchJson<{
    items?: Record<string, unknown>[];
    total?: number;
    limit?: number;
    offset?: number;
    has_more?: boolean;
  }>(`${API_BASE}/partner/anime?${params.toString()}`, signal);

  const items = Array.isArray(data.items)
    ? data.items.map((raw) => normalizePartnerItem(raw, true))
    : [];

  return {
    items,
    total: typeof data.total === 'number' ? data.total : items.length,
    limit: typeof data.limit === 'number' ? data.limit : options.limit ?? 60,
    offset: typeof data.offset === 'number' ? data.offset : options.offset ?? 0,
    hasMore: Boolean(data.has_more),
  };
}

export async function fetchPartnerTitle(
  id: string,
  signal?: AbortSignal
): Promise<CatalogTitle | null> {
  const clean = id.trim();
  if (!clean) return null;
  const data = await fetchJson<{
    found?: boolean;
    item?: Record<string, unknown>;
  }>(
    `${API_BASE}/partner/title/${encodeURIComponent(clean)}`,
    signal,
    DETAIL_CACHE_TTL_MS
  );

  if (data.found === false || !data.item) return null;
  return normalizePartnerItem(data.item);
}

/**
 * Deduplicate partner catalog results with Vibix search results by kp_id / imdb_id / id.
 * Prioritizes partner cards while preserving Vibix altPlayer when missing on the partner item.
 */
export function mergePartnerAndVibixResults(
  partnerItems: CatalogTitle[],
  vibixItems: CatalogTitle[]
): CatalogTitle[] {
  const result: CatalogTitle[] = [];
  const kpIndex = new Map<string, number>();
  const imdbIndex = new Map<string, number>();
  const idSet = new Set<string>();

  for (const item of partnerItems) {
    const idx = result.length;
    result.push(item);
    idSet.add(item.id);
    if (item.kpId) kpIndex.set(item.kpId, idx);
    if (item.imdbId) imdbIndex.set(item.imdbId, idx);
  }

  for (const vx of vibixItems) {
    const matchedIdx =
      (vx.kpId ? kpIndex.get(vx.kpId) : undefined) ??
      (vx.imdbId ? imdbIndex.get(vx.imdbId) : undefined);

    if (matchedIdx !== undefined) {
      const existing = result[matchedIdx];
      if (!existing.altPlayer && vx.altPlayer) {
        result[matchedIdx] = {
          ...existing,
          altPlayer: vx.altPlayer,
        };
      }
      continue;
    }

    if (idSet.has(vx.id)) continue;
    idSet.add(vx.id);
    if (vx.kpId) kpIndex.set(vx.kpId, result.length);
    if (vx.imdbId) imdbIndex.set(vx.imdbId, result.length);
    result.push(vx);
  }

  return result;
}

export async function searchVibixCatalog(
  query: string,
  limit = 30,
  signal?: AbortSignal
): Promise<CatalogTitle[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const params = new URLSearchParams({q, limit: String(limit)});
  const data = await fetchJson<{items?: Record<string, unknown>[]}>(
    `${API_BASE}/ext/search?${params.toString()}`,
    signal
  );
  return Array.isArray(data.items) ? data.items.map(normalizeVibixItem) : [];
}

export async function searchMetadataCatalog(
  query: string,
  type: 'all' | 'movie' | 'tv' = 'all',
  page = 1,
  signal?: AbortSignal
): Promise<CatalogTitle[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const params = new URLSearchParams({q, type, page: String(page)});
  const data = await fetchJson<{items?: Record<string, unknown>[]}>(
    `${API_BASE}/metadata/search?${params.toString()}`,
    signal
  );
  return Array.isArray(data.items) ? data.items.map(normalizeMetadataItem) : [];
}

export async function fetchVibixItem(
  id: string,
  signal?: AbortSignal
): Promise<CatalogTitle | null> {
  const data = await fetchJson<{item?: Record<string, unknown>}>(
    `${API_BASE}/ext/item/${encodeURIComponent(id)}`,
    signal,
    DETAIL_CACHE_TTL_MS
  );
  return data.item ? normalizeVibixItem(data.item) : null;
}

export async function fetchMetadataItem(
  id: string,
  signal?: AbortSignal
): Promise<CatalogTitle | null> {
  const data = await fetchJson<{item?: Record<string, unknown>}>(
    `${API_BASE}/metadata/item/${encodeURIComponent(id)}`,
    signal,
    DETAIL_CACHE_TTL_MS
  );
  return data.item ? normalizeMetadataItem(data.item) : null;
}

export async function resolveVibixPlayer(
  kpId: string | null,
  imdbId: string | null,
  signal?: AbortSignal
): Promise<{found: boolean; altPlayer: AltPlayerData | null}> {
  const params = new URLSearchParams();
  if (kpId && /^\d+$/.test(kpId)) params.set('kp_id', kpId);
  if (imdbId && /^tt\d+$/.test(imdbId)) params.set('imdb_id', imdbId);
  if (!params.toString()) return {found: false, altPlayer: null};

  const data = await fetchJson<{found?: boolean; alt_player?: AltPlayerData | null}>(
    `${API_BASE}/ext/resolve?${params.toString()}`,
    signal,
    DETAIL_CACHE_TTL_MS
  );
  return {
    found: Boolean(data.found),
    altPlayer: sanitizeAltPlayer(data.alt_player),
  };
}

export async function fetchVibixMeta(
  kpId: string | null,
  imdbId: string | null,
  mediaType: 'movie' | 'tv',
  signal?: AbortSignal
): Promise<{found: boolean; seasons: SeasonEntry[]; voiceovers: string[]}> {
  const params = new URLSearchParams({media_type: mediaType});
  if (kpId && /^\d+$/.test(kpId)) params.set('kp_id', kpId);
  if (imdbId && /^tt\d+$/.test(imdbId)) params.set('imdb_id', imdbId);
  if (!params.has('kp_id') && !params.has('imdb_id')) {
    return {found: false, seasons: [], voiceovers: []};
  }

  const data = await fetchJson<{
    found?: boolean;
    seasons?: unknown;
    voiceovers?: unknown;
  }>(`${API_BASE}/ext/meta?${params.toString()}`, signal, DETAIL_CACHE_TTL_MS);

  return {
    found: Boolean(data.found),
    seasons: normalizeSeasons(data.seasons),
    voiceovers: normalizeStringArray(data.voiceovers),
  };
}
