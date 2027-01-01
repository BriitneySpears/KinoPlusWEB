const API_BASE = 'https://ikino.plus/api';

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

export interface SeasonEntry {
  season: number;
  episodes: number[];
}

export interface CatalogTitle {
  id: string;
  source: 'vibix' | 'metadata';
  mediaType: 'movie' | 'tv';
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
}

export interface WatchHistoryItem {
  id: string;
  source: 'vibix' | 'metadata';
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

export function normalizeSeasons(raw: unknown): SeasonEntry[] {
  if (!raw) return [];
  const result: SeasonEntry[] = [];

  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (!entry || typeof entry !== 'object') continue;
      const obj = entry as Record<string, unknown>;
      const seasonNum = Number(obj.season ?? obj.season_number ?? obj.number);
      if (!Number.isFinite(seasonNum) || seasonNum <= 0) continue;

      let episodes: number[] = [];
      if (Array.isArray(obj.episodes)) {
        episodes = obj.episodes
          .map((ep) => {
            if (typeof ep === 'number') return ep;
            if (typeof ep === 'string') return Number.parseInt(ep, 10);
            if (ep && typeof ep === 'object') {
              const epObj = ep as Record<string, unknown>;
              return Number(epObj.episode ?? epObj.episode_number ?? epObj.number);
            }
            return NaN;
          })
          .filter((n) => Number.isFinite(n) && n > 0);
      } else if (typeof obj.episode_count === 'number' && obj.episode_count > 0) {
        const count = Math.min(200, Math.floor(obj.episode_count));
        episodes = Array.from({length: count}, (_, i) => i + 1);
      } else if (typeof obj.episodes === 'number' && obj.episodes > 0) {
        const count = Math.min(200, Math.floor(obj.episodes));
        episodes = Array.from({length: count}, (_, i) => i + 1);
      }

      if (episodes.length > 0) {
        const uniqueSorted = Array.from(new Set(episodes)).sort((a, b) => a - b);
        result.push({season: seasonNum, episodes: uniqueSorted});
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
        const count = Math.min(200, Math.floor(v));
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

export function normalizeVibixItem(raw: Record<string, unknown>): CatalogTitle {
  const rawType = String(raw.type ?? raw.tmdb_type ?? '').toLowerCase();
  const isTv =
    rawType.includes('сериал') ||
    rawType.includes('tv') ||
    rawType.includes('series') ||
    rawType.includes('аниме') && Array.isArray(raw.seasons) && raw.seasons.length > 0;

  const kpRaw = cleanId(raw.kp_id);
  const kpId = kpRaw && /^\d+$/.test(kpRaw) ? kpRaw : null;
  const imdbRaw = cleanId(raw.imdb_id);
  const imdbId = imdbRaw && /^tt\d+$/.test(imdbRaw) ? imdbRaw : null;
  const rawId = cleanId(raw.bot_id ?? raw.code ?? raw.id) ?? `vx-${kpId ?? Math.random().toString(36).slice(2, 8)}`;

  const rating =
    formatRating(raw.rating_kp) ??
    formatRating(raw.rating_imdb) ??
    formatRating(raw.rating_tmdb);

  const yearNum = Number(raw.year);
  const year = Number.isFinite(yearNum) && yearNum > 1890 ? yearNum : null;

  const altRaw =
    raw.alt_player && typeof raw.alt_player === 'object'
      ? (raw.alt_player as AltPlayerData)
      : null;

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
    altPlayer: altRaw,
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
  const rawId = cleanId(raw.kino_id ?? raw.id) ?? `md-${kpId ?? raw.tmdb_id ?? Math.random().toString(36).slice(2, 8)}`;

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
    altPlayer:
      raw.alt_player && typeof raw.alt_player === 'object'
        ? (raw.alt_player as AltPlayerData)
        : null,
    seasons: normalizeSeasons(raw.seasons),
    voiceovers: normalizeStringArray(raw.voiceovers),
  };
}

async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, {
    method: 'GET',
    mode: 'cors',
    credentials: 'omit',
    signal,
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
  return data as T;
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
    signal
  );
  return data.item ? normalizeVibixItem(data.item) : null;
}

export async function fetchMetadataItem(
  id: string,
  signal?: AbortSignal
): Promise<CatalogTitle | null> {
  const data = await fetchJson<{item?: Record<string, unknown>}>(
    `${API_BASE}/metadata/item/${encodeURIComponent(id)}`,
    signal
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
    signal
  );
  return {
    found: Boolean(data.found),
    altPlayer: data.alt_player ?? null,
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
  }>(`${API_BASE}/ext/meta?${params.toString()}`, signal);

  return {
    found: Boolean(data.found),
    seasons: normalizeSeasons(data.seasons),
    voiceovers: normalizeStringArray(data.voiceovers),
  };
}
