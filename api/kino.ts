const UPSTREAM_BASE = 'https://ikino.plus/api';
const UPSTREAM_TIMEOUT_MS = 15000;
const USER_AGENT = 'Mozilla/5.0';

const ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const KP_ID_RE = /^\d{1,12}$/;
const IMDB_ID_RE = /^tt\d{4,12}$/;
const ALLOWED_TYPES = new Set(['all', 'movie', 'tv', 'site']);
const ALLOWED_MEDIA_TYPES = new Set(['movie', 'tv']);

interface VercelLikeRequest {
  method?: string;
  url?: string;
  query?: Record<string, string | string[] | undefined>;
}

interface VercelLikeResponse {
  status: (code: number) => VercelLikeResponse;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
}

function singleQuery(raw: string | string[] | undefined): string {
  if (typeof raw === 'string') return raw.trim();
  if (Array.isArray(raw) && typeof raw[0] === 'string') return raw[0].trim();
  return '';
}

function clampInt(raw: string, fallback: number, min: number, max: number): number {
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

function extractRoutePath(req: VercelLikeRequest): string {
  const rawPath = req.query?.__path;
  if (Array.isArray(rawPath) && rawPath.length > 0) {
    return rawPath.join('/').replace(/^\/+|\/+$/g, '');
  }
  const fromQuery = singleQuery(rawPath);
  if (fromQuery) {
    return fromQuery.replace(/^\/+|\/+$/g, '');
  }
  const rawUrl = req.url || '';
  const pathname = rawUrl.split('?')[0] || '';
  return pathname.replace(/^\/api\/kino\/?/, '').replace(/\/+$/g, '');
}

function buildQueryParams(req: VercelLikeRequest): URLSearchParams {
  const params = new URLSearchParams();
  if (req.query) {
    for (const [k, v] of Object.entries(req.query)) {
      if (k === '__path') continue;
      const val = singleQuery(v);
      if (val) params.set(k, val);
    }
    return params;
  }
  const rawUrl = req.url || '';
  const qIndex = rawUrl.indexOf('?');
  if (qIndex !== -1) {
    const parsed = new URLSearchParams(rawUrl.slice(qIndex + 1));
    parsed.delete('__path');
    return parsed;
  }
  return params;
}

export default async function handler(
  req: VercelLikeRequest,
  res: VercelLikeResponse
): Promise<void> {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.status(405).json({error: 'Метод не поддерживается'});
    return;
  }

  const routePath = extractRoutePath(req);
  const incoming = buildQueryParams(req);

  let upstreamPath = '';
  const upstreamParams = new URLSearchParams();
  let cacheHeader = 'public, s-maxage=120, stale-while-revalidate=300';

  if (routePath === 'ext/search') {
    const q = (incoming.get('q') || '').trim();
    if (q.length < 2) {
      res.status(200).json({items: [], enabled: true});
      return;
    }
    const limit = clampInt(incoming.get('limit') || '30', 30, 1, 60);
    upstreamPath = 'ext/search';
    upstreamParams.set('q', q.slice(0, 120));
    upstreamParams.set('limit', String(limit));
  } else if (routePath.startsWith('ext/item/')) {
    const id = routePath.slice('ext/item/'.length);
    if (!ID_RE.test(id)) {
      res.status(400).json({error: 'Некорректный идентификатор'});
      return;
    }
    upstreamPath = `ext/item/${encodeURIComponent(id)}`;
    cacheHeader = 'public, s-maxage=300, stale-while-revalidate=600';
  } else if (routePath === 'ext/resolve') {
    const kpId = (incoming.get('kp_id') || '').trim();
    const imdbId = (incoming.get('imdb_id') || '').trim();
    if (kpId && KP_ID_RE.test(kpId)) upstreamParams.set('kp_id', kpId);
    if (imdbId && IMDB_ID_RE.test(imdbId)) upstreamParams.set('imdb_id', imdbId);
    if (!upstreamParams.toString()) {
      res.status(400).json({
        found: false,
        alt_player: null,
        error: 'Укажите kp_id или imdb_id',
      });
      return;
    }
    upstreamPath = 'ext/resolve';
  } else if (routePath === 'ext/meta') {
    const kpId = (incoming.get('kp_id') || '').trim();
    const imdbId = (incoming.get('imdb_id') || '').trim();
    const mediaType = (incoming.get('media_type') || '').trim();
    if (kpId && KP_ID_RE.test(kpId)) upstreamParams.set('kp_id', kpId);
    if (imdbId && IMDB_ID_RE.test(imdbId)) upstreamParams.set('imdb_id', imdbId);
    if (mediaType && ALLOWED_MEDIA_TYPES.has(mediaType)) {
      upstreamParams.set('media_type', mediaType);
    }
    if (!upstreamParams.has('kp_id') && !upstreamParams.has('imdb_id')) {
      res.status(400).json({found: false, seasons: [], voiceovers: []});
      return;
    }
    upstreamPath = 'ext/meta';
    cacheHeader = 'public, s-maxage=300, stale-while-revalidate=600';
  } else if (routePath === 'metadata/trending') {
    const rawType = (incoming.get('type') || 'all').trim();
    const type = ALLOWED_TYPES.has(rawType) ? rawType : 'all';
    const page = clampInt(incoming.get('page') || '1', 1, 1, 500);
    upstreamPath = 'metadata/trending';
    upstreamParams.set('type', type);
    upstreamParams.set('page', String(page));
    cacheHeader = 'public, s-maxage=300, stale-while-revalidate=600';
  } else if (routePath === 'metadata/search') {
    const q = (incoming.get('q') || '').trim();
    if (q.length < 2) {
      res.status(200).json({items: [], page: 1, total_pages: 1, total_results: 0});
      return;
    }
    const rawType = (incoming.get('type') || 'all').trim();
    const type = ALLOWED_TYPES.has(rawType) ? rawType : 'all';
    const page = clampInt(incoming.get('page') || '1', 1, 1, 500);
    upstreamPath = 'metadata/search';
    upstreamParams.set('q', q.slice(0, 120));
    upstreamParams.set('type', type);
    upstreamParams.set('page', String(page));
  } else if (routePath.startsWith('metadata/item/')) {
    const id = routePath.slice('metadata/item/'.length);
    if (!ID_RE.test(id)) {
      res.status(400).json({error: 'Некорректный идентификатор'});
      return;
    }
    upstreamPath = `metadata/item/${encodeURIComponent(id)}`;
    cacheHeader = 'public, s-maxage=300, stale-while-revalidate=600';
  } else {
    res.status(404).json({error: 'Маршрут не найден'});
    return;
  }

  const qs = upstreamParams.toString();
  const targetUrl = new URL(`${UPSTREAM_BASE}/${upstreamPath}${qs ? `?${qs}` : ''}`);
  if (targetUrl.origin !== 'https://ikino.plus' || !targetUrl.pathname.startsWith('/api/')) {
    res.status(400).json({error: 'Недопустимый путь запроса'});
    return;
  }

  try {
    const upstreamRes = await fetch(targetUrl, {
      method: 'GET',
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });

    const contentType = upstreamRes.headers.get('content-type') || '';
    if (!upstreamRes.ok) {
      const code =
        upstreamRes.status >= 400 && upstreamRes.status < 600
          ? upstreamRes.status
          : 502;
      res.status(code).json({error: 'Внешний каталог временно недоступен'});
      return;
    }

    if (!contentType.includes('application/json')) {
      res.status(502).json({error: 'Внешний каталог вернул некорректный ответ'});
      return;
    }

    const payload: unknown = await upstreamRes.json();
    res.setHeader('Cache-Control', cacheHeader);
    res.status(200).json(payload);
  } catch (err) {
    const isTimeout =
      err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    res.status(isTimeout ? 504 : 502).json({
      error: isTimeout
        ? 'Каталог отвечает слишком долго. Попробуйте ещё раз.'
        : 'Не удалось связаться с внешним каталогом.',
    });
  }
}
