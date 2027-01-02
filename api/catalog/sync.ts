import {
  getSupabaseAdmin,
  readJsonBody,
  sanitizeHttpUrl,
  sendJson,
  type NodeLikeRequest,
  type NodeLikeResponse,
} from '../_lib/supabaseServer.js';

const MAX_BATCH = 40;
const ALLOWED_CATEGORIES = new Set(['all', 'movie', 'tv']);
const ID_RE = /^[a-zA-Z0-9_.-]{1,80}$/;

function cleanStr(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, maxLen);
}

export default async function handler(
  req: NodeLikeRequest,
  res: NodeLikeResponse
): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, {error: 'Метод не поддерживается'});
    return;
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    sendJson(res, 200, {synced: 0, configured: false});
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req, 512 * 1024);
  } catch {
    sendJson(res, 400, {error: 'Некорректное тело запроса'});
    return;
  }

  const rawItems = Array.isArray(body.items) ? body.items.slice(0, MAX_BATCH) : [];
  if (rawItems.length === 0) {
    sendJson(res, 200, {synced: 0});
    return;
  }

  const isTrending = Boolean(body.isTrending);
  const rawCategory = cleanStr(body.trendingCategory, 16) || 'all';
  const trendingCategory = ALLOWED_CATEGORIES.has(rawCategory) ? rawCategory : 'all';
  const baseRank =
    typeof body.baseRank === 'number' && Number.isFinite(body.baseRank)
      ? Math.max(0, Math.floor(body.baseRank))
      : 0;

  const nowIso = new Date().toISOString();
  const rows: Record<string, unknown>[] = [];

  for (let i = 0; i < rawItems.length; i++) {
    const raw = rawItems[i];
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;

    const id = cleanStr(item.id, 80);
    const title = cleanStr(item.title, 220);
    if (!id || !ID_RE.test(id) || !title) continue;

    const source =
      item.source === 'partner'
        ? 'partner'
        : item.source === 'vibix'
          ? 'vibix'
          : 'metadata';
    const mediaType = item.mediaType === 'tv' ? 'tv' : 'movie';
    const yearNum = Number(item.year);
    const year = Number.isFinite(yearNum) && yearNum > 1890 && yearNum < 2100 ? yearNum : null;
    const rating = item.rating ? cleanStr(String(item.rating), 8) : null;
    const posterUrl = sanitizeHttpUrl(item.posterUrl);
    const backdropUrl = sanitizeHttpUrl(item.backdropUrl);
    const kpRaw = item.kpId ? cleanStr(String(item.kpId), 16) : '';
    const kpId = /^\d{1,12}$/.test(kpRaw) ? kpRaw : null;
    const imdbRaw = item.imdbId ? cleanStr(String(item.imdbId), 16) : '';
    const imdbId = /^tt\d{4,12}$/.test(imdbRaw) ? imdbRaw : null;

    let safeAltPlayer: Record<string, unknown> | null = null;
    if (item.altPlayer && typeof item.altPlayer === 'object' && !Array.isArray(item.altPlayer)) {
      const ap = item.altPlayer as Record<string, unknown>;
      safeAltPlayer = {
        publisher_id: ap.publisher_id != null ? cleanStr(String(ap.publisher_id), 32) : undefined,
        data_type: ap.data_type != null ? cleanStr(String(ap.data_type), 32) : undefined,
        data_id: ap.data_id != null ? cleanStr(String(ap.data_id), 64) : undefined,
        embed_type: ap.embed_type != null ? cleanStr(String(ap.embed_type), 32) : undefined,
        embed_id: ap.embed_id != null ? cleanStr(String(ap.embed_id), 64) : undefined,
        iframe_url: sanitizeHttpUrl(ap.iframe_url) ?? undefined,
        quality: ap.quality != null ? cleanStr(String(ap.quality), 32) : undefined,
      };
    }

    const safePayload = {
      id,
      source,
      mediaType,
      title,
      originalTitle: item.originalTitle ? cleanStr(item.originalTitle, 220) : undefined,
      year,
      rating,
      runtime: item.runtime ? cleanStr(item.runtime, 40) : null,
      countries: Array.isArray(item.countries)
        ? item.countries.slice(0, 8).map((c) => cleanStr(c, 60)).filter(Boolean)
        : [],
      genres: Array.isArray(item.genres)
        ? item.genres.slice(0, 8).map((g) => cleanStr(g, 60)).filter(Boolean)
        : [],
      cast: Array.isArray(item.cast)
        ? item.cast.slice(0, 12).map((c) => cleanStr(c, 80)).filter(Boolean)
        : [],
      director: item.director ? cleanStr(item.director, 120) : null,
      ageRating: item.ageRating ? cleanStr(item.ageRating, 10) : null,
      description: cleanStr(item.description, 2500),
      posterUrl,
      backdropUrl,
      kpId,
      imdbId,
      altPlayer: safeAltPlayer,
      seasons: Array.isArray(item.seasons) ? item.seasons.slice(0, 50) : [],
      voiceovers: Array.isArray(item.voiceovers)
        ? item.voiceovers.slice(0, 30).map((v) => cleanStr(v, 80)).filter(Boolean)
        : [],
    };

    const row: Record<string, unknown> = {
      id,
      source,
      media_type: mediaType,
      title,
      year,
      rating,
      poster_url: posterUrl,
      backdrop_url: backdropUrl,
      kp_id: kpId,
      imdb_id: imdbId,
      payload: safePayload,
      updated_at: nowIso,
    };

    if (isTrending) {
      row.is_trending = true;
      row.trending_category = trendingCategory;
      row.trending_rank = baseRank + i + 1;
    }

    rows.push(row);
  }

  if (rows.length === 0) {
    sendJson(res, 200, {synced: 0});
    return;
  }

  const {error} = await supabase
    .from('catalog_cache')
    .upsert(rows, {onConflict: 'id'});

  if (error) {
    sendJson(res, 500, {error: 'Не удалось обновить кэш каталога'});
    return;
  }

  sendJson(res, 200, {synced: rows.length, configured: true});
}
