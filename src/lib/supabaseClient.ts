import {createClient, type SupabaseClient} from '@supabase/supabase-js';
import type {CatalogTitle, WatchHistoryItem} from './kinoApi';

const supabaseUrl = String(import.meta.env.VITE_SUPABASE_URL ?? '').trim();
// Support Supabase's current Publishable Key (sb_publishable_...) with legacy anon fallback
const supabasePublishableKey = String(
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
    import.meta.env.VITE_SUPABASE_ANON_KEY ??
    ''
).trim();

export const isSupabaseConfigured = Boolean(
  supabaseUrl && supabasePublishableKey
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

// --- Fast Catalog Cache Reads (Supabase) ---

export async function fetchCachedTrending(
  category: 'all' | 'movie' | 'tv',
  limit = 20
): Promise<{items: CatalogTitle[]; updatedAt: string | null}> {
  if (!supabase) return {items: [], updatedAt: null};
  let query = supabase
    .from('catalog_cache')
    .select('payload, updated_at')
    .eq('is_trending', true)
    .order('trending_rank', {ascending: true, nullsFirst: false})
    .order('updated_at', {ascending: false})
    .limit(limit);

  if (category === 'all') {
    query = query.eq('trending_category', 'all');
  } else {
    query = query.eq('media_type', category);
  }

  const {data, error} = await query;
  if (error || !data || data.length === 0) {
    return {items: [], updatedAt: null};
  }

  const items = data
    .map((row) => row.payload as CatalogTitle)
    .filter((item) => item && typeof item.id === 'string' && typeof item.title === 'string');

  const updatedAt = typeof data[0]?.updated_at === 'string' ? data[0].updated_at : null;
  return {items, updatedAt};
}

export async function searchCachedCatalog(
  q: string,
  limit = 24
): Promise<CatalogTitle[]> {
  if (!supabase || q.trim().length < 2) return [];
  const safeTerm = q.trim().replace(/[%_,]/g, ' ');
  const {data, error} = await supabase
    .from('catalog_cache')
    .select('payload')
    .ilike('title', `%${safeTerm}%`)
    .order('updated_at', {ascending: false})
    .limit(limit);

  if (error || !data) return [];
  return data
    .map((row) => row.payload as CatalogTitle)
    .filter((item) => item && typeof item.id === 'string');
}

export async function fetchCachedItemById(id: string): Promise<CatalogTitle | null> {
  if (!supabase || !id) return null;
  const {data, error} = await supabase
    .from('catalog_cache')
    .select('payload')
    .eq('id', id)
    .maybeSingle();
  if (error || !data?.payload) return null;
  return data.payload as CatalogTitle;
}

// Fire-and-forget cache write through our server endpoint (never exposes secret key to browser)
export function syncItemsToCatalogCache(
  items: CatalogTitle[],
  options?: {
    isTrending?: boolean;
    trendingCategory?: 'all' | 'movie' | 'tv';
    baseRank?: number;
  }
): void {
  if (!isSupabaseConfigured || items.length === 0) return;
  void fetch('/api/catalog/sync', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({
      items: items.slice(0, 40),
      isTrending: Boolean(options?.isTrending),
      trendingCategory: options?.trendingCategory ?? 'all',
      baseRank: options?.baseRank ?? 0,
    }),
  }).catch(() => undefined);
}

// --- Profiles ---

export async function loadOrCreateProfile(
  userId: string,
  email: string,
  fallbackName = ''
): Promise<string> {
  if (!supabase) return fallbackName || email.split('@')[0];

  const {data} = await supabase
    .from('profiles')
    .select('display_name')
    .eq('id', userId)
    .maybeSingle();

  if (data?.display_name) return String(data.display_name);

  const displayName = fallbackName.trim() || email.split('@')[0].slice(0, 24);
  await supabase.from('profiles').upsert({
    id: userId,
    email,
    display_name: displayName,
    updated_at: new Date().toISOString(),
  });
  return displayName;
}

// --- Favorites Sync ---

export async function loadUserFavorites(userId: string): Promise<CatalogTitle[]> {
  if (!supabase) return [];
  const {data, error} = await supabase
    .from('favorites')
    .select('payload')
    .eq('user_id', userId)
    .order('created_at', {ascending: false})
    .limit(200);
  if (error || !data) return [];
  return data
    .map((row) => row.payload as CatalogTitle)
    .filter((item) => item && typeof item.id === 'string');
}

export async function upsertUserFavorite(
  userId: string,
  item: CatalogTitle
): Promise<void> {
  if (!supabase) return;
  await supabase.from('favorites').upsert(
    {
      user_id: userId,
      title_id: item.id,
      source: item.source,
      payload: item,
    },
    {onConflict: 'user_id,title_id'}
  );
}

export async function deleteUserFavorite(
  userId: string,
  titleId: string
): Promise<void> {
  if (!supabase) return;
  await supabase
    .from('favorites')
    .delete()
    .eq('user_id', userId)
    .eq('title_id', titleId);
}

// --- Watch History Sync ---

export async function loadUserWatchHistory(
  userId: string
): Promise<WatchHistoryItem[]> {
  if (!supabase) return [];
  const {data, error} = await supabase
    .from('watch_history')
    .select('title_id, source, media_type, title, year, poster_url, kp_id, imdb_id, season, episode, watched_at')
    .eq('user_id', userId)
    .order('watched_at', {ascending: false})
    .limit(20);
  if (error || !data) return [];
  return data.map((row) => ({
    id: String(row.title_id),
    source:
      row.source === 'partner'
        ? 'partner'
        : row.source === 'vibix'
          ? 'vibix'
          : 'metadata',
    mediaType: row.media_type === 'tv' ? 'tv' : 'movie',
    title: String(row.title),
    year: typeof row.year === 'number' ? row.year : null,
    posterUrl: typeof row.poster_url === 'string' ? row.poster_url : null,
    kpId: typeof row.kp_id === 'string' ? row.kp_id : null,
    imdbId: typeof row.imdb_id === 'string' ? row.imdb_id : null,
    season: typeof row.season === 'number' ? row.season : undefined,
    episode: typeof row.episode === 'number' ? row.episode : undefined,
    watchedAt: row.watched_at ? Date.parse(String(row.watched_at)) : Date.now(),
  }));
}

export async function upsertUserWatchHistory(
  userId: string,
  entry: WatchHistoryItem
): Promise<void> {
  if (!supabase) return;
  await supabase.from('watch_history').upsert(
    {
      user_id: userId,
      title_id: entry.id,
      source: entry.source,
      media_type: entry.mediaType,
      title: entry.title,
      year: entry.year,
      poster_url: entry.posterUrl,
      kp_id: entry.kpId,
      imdb_id: entry.imdbId,
      season: entry.season ?? null,
      episode: entry.episode ?? null,
      watched_at: new Date(entry.watchedAt).toISOString(),
    },
    {onConflict: 'user_id,title_id'}
  );
}

export async function clearUserWatchHistory(userId: string): Promise<void> {
  if (!supabase) return;
  await supabase.from('watch_history').delete().eq('user_id', userId);
}

// --- Multi-Profile ("Кто смотрит?") CRUD ---

export interface UserSubProfile {
  id: string;
  userId: string;
  name: string;
  avatarColor: string;
  isKids: boolean;
  sortOrder: number;
}

export const PROFILE_AVATAR_COLORS = [
  '#FFE01B',
  '#19A7D6',
  '#4BC47C',
  '#F06A2E',
  '#D457C7',
  '#8B7AE8',
] as const;

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

function sanitizeProfileColor(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.trim() : '';
  return HEX_COLOR_RE.test(s) ? s : PROFILE_AVATAR_COLORS[0];
}

export async function loadUserProfiles(userId: string): Promise<UserSubProfile[]> {
  if (!supabase || !userId) return [];
  const {data, error} = await supabase
    .from('user_profiles')
    .select('id, user_id, name, avatar_color, is_kids, sort_order')
    .eq('user_id', userId)
    .order('sort_order', {ascending: true})
    .order('created_at', {ascending: true})
    .limit(6);
  if (error || !data) return [];
  return data
    .map((row) => ({
      id: String(row.id),
      userId: String(row.user_id),
      name: String(row.name ?? '').trim().slice(0, 24),
      avatarColor: sanitizeProfileColor(row.avatar_color),
      isKids: Boolean(row.is_kids),
      sortOrder: typeof row.sort_order === 'number' ? row.sort_order : 0,
    }))
    .filter((p) => p.id && p.name.length > 0);
}

export async function createUserProfile(
  userId: string,
  input: {name: string; avatarColor: string; isKids: boolean; sortOrder: number}
): Promise<{profile: UserSubProfile | null; error: string | null}> {
  if (!supabase) return {profile: null, error: 'База данных не подключена'};
  const cleanName = input.name.trim().slice(0, 24);
  if (!cleanName) return {profile: null, error: 'Введите имя профиля'};
  const color = sanitizeProfileColor(input.avatarColor);

  const {data, error} = await supabase
    .from('user_profiles')
    .insert({
      user_id: userId,
      name: cleanName,
      avatar_color: color,
      is_kids: Boolean(input.isKids),
      sort_order: Math.max(0, Math.floor(input.sortOrder)),
      updated_at: new Date().toISOString(),
    })
    .select('id, user_id, name, avatar_color, is_kids, sort_order')
    .single();

  if (error || !data) {
    return {
      profile: null,
      error: error?.message?.includes('Максимум 6')
        ? 'Можно создать не более 6 профилей'
        : 'Не удалось сохранить профиль. Проверьте SQL-таблицу user_profiles.',
    };
  }

  return {
    profile: {
      id: String(data.id),
      userId: String(data.user_id),
      name: String(data.name),
      avatarColor: sanitizeProfileColor(data.avatar_color),
      isKids: Boolean(data.is_kids),
      sortOrder: typeof data.sort_order === 'number' ? data.sort_order : 0,
    },
    error: null,
  };
}

export async function deleteUserProfile(
  userId: string,
  profileId: string
): Promise<{ok: boolean; error: string | null}> {
  if (!supabase) return {ok: false, error: 'База данных не подключена'};
  const {error} = await supabase
    .from('user_profiles')
    .delete()
    .eq('id', profileId)
    .eq('user_id', userId);
  if (error) {
    return {ok: false, error: 'Не удалось удалить профиль'};
  }
  return {ok: true, error: null};
}

