const UPSTREAM_BASE = 'https://ikino.plus/api';
const UPSTREAM_TIMEOUT_MS = 12000;
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const KP_ID_RE = /^\d{1,12}$/;
const IMDB_ID_RE = /^tt\d{4,12}$/;
const ALLOWED_TYPES = new Set(['all', 'movie', 'tv', 'site']);
const ALLOWED_MEDIA_TYPES = new Set(['movie', 'tv']);

interface NodeLikeRequest {
  method?: string;
  url?: string;
  headers?: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
}

interface NodeLikeResponse {
  statusCode?: number;
  setHeader: (name: string, value: string) => void;
  end?: (chunk?: string) => void;
  status?: (code: number) => NodeLikeResponse;
  json?: (body: unknown) => void;
}

function sendJson(
  res: NodeLikeResponse,
  statusCode: number,
  body: unknown,
  cacheControl?: string
): void {
  if (cacheControl) {
    res.setHeader('Cache-Control', cacheControl);
  }
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    const next = res.status(statusCode);
    if (next && typeof next.json === 'function') {
      next.json(body);
    } else {
      res.json(body);
    }
    return;
  }
  res.statusCode = statusCode;
  if (typeof res.end === 'function') {
    res.end(JSON.stringify(body));
  }
}

function clampInt(raw: string, fallback: number, min: number, max: number): number {
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

function extractQueryParams(req: NodeLikeRequest): URLSearchParams {
  const params = new URLSearchParams();
  if (req.query) {
    for (const [k, v] of Object.entries(req.query)) {
      const val = Array.isArray(v) ? v.join('/') : (v ?? '');
      if (val) params.set(k, String(val).trim());
    }
  }
  const rawUrl = req.url || '';
  const qIndex = rawUrl.indexOf('?');
  if (qIndex !== -1) {
    const parsed = new URLSearchParams(rawUrl.slice(qIndex + 1));
    parsed.forEach((value, key) => {
      if (!params.has(key)) params.set(key, value);
    });
  }
  return params;
}

function extractRoutePath(req: NodeLikeRequest, params: URLSearchParams): string {
  const fromQuery = params.get('__path') || params.get('path') || '';
  if (fromQuery) {
    return decodeURIComponent(fromQuery).replace(/^\/+|\/+$/g, '');
  }
  const rawUrl = (req.url || '').split('?')[0] || '';
  const stripped = rawUrl.replace(/^\/api\/kino\/?/, '').replace(/^\/+|\/+$/g, '');
  return stripped;
}

async function fetchWithRetry(url: URL): Promise<globalThis.Response> {
  const headers = {
    'User-Agent': USER_AGENT,
    Accept: 'application/json, text/plain, */*',
    'Accept-Language': 'ru-RU,ru;q=0.9,en;q=0.8',
  };

  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });
      if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 429)) {
        return res;
      }
      lastErr = new Error(`Upstream HTTP ${res.status}`);
    } catch (err) {
      lastErr = err;
    }
    if (attempt === 0) {
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  throw lastErr;
}

export default async function handler(
  req: NodeLikeRequest,
  res: NodeLikeResponse
): Promise<void> {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    sendJson(res, 405, {error: 'Метод не поддерживается'});
    return;
  }

  const incoming = extractQueryParams(req);
  const routePath = extractRoutePath(req, incoming);
  incoming.delete('__path');
  incoming.delete('path');

  if (routePath === 'health' || routePath === '') {
    sendJson(res, 200, {ok: true, service: 'kino-plus-proxy', upstream: 'ikino.plus'});
    return;
  }

  let upstreamPath = '';
  const upstreamParams = new URLSearchParams();
  let cacheHeader = 'public, s-maxage=120, stale-while-revalidate=300';

  if (routePath === 'ext/search') {
    const q = (incoming.get('q') || '').trim();
    if (q.length < 2) {
      sendJson(res, 200, {items: [], enabled: true});
      return;
    }
    const limit = clampInt(incoming.get('limit') || '30', 30, 1, 60);
    upstreamPath = 'ext/search';
    upstreamParams.set('q', q.slice(0, 120));
    upstreamParams.set('limit', String(limit));
  } else if (routePath.startsWith('ext/item/')) {
    const id = routePath.slice('ext/item/'.length);
    if (!ID_RE.test(id)) {
      sendJson(res, 400, {error: 'Некорректный идентификатор'});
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
      sendJson(res, 400, {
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
      sendJson(res, 400, {found: false, seasons: [], voiceovers: []});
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
      sendJson(res, 200, {items: [], page: 1, total_pages: 1, total_results: 0});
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
      sendJson(res, 400, {error: 'Некорректный идентификатор'});
      return;
    }
    upstreamPath = `metadata/item/${encodeURIComponent(id)}`;
    cacheHeader = 'public, s-maxage=300, stale-while-revalidate=600';
  } else {
    sendJson(res, 404, {error: `Маршрут не найден: ${routePath}`});
    return;
  }

  const qs = upstreamParams.toString();
  const targetUrl = new URL(`${UPSTREAM_BASE}/${upstreamPath}${qs ? `?${qs}` : ''}`);
  if (targetUrl.origin !== 'https://ikino.plus' || !targetUrl.pathname.startsWith('/api/')) {
    sendJson(res, 400, {error: 'Недопустимый путь запроса'});
    return;
  }

  try {
    const upstreamRes = await fetchWithRetry(targetUrl);
    const contentType = upstreamRes.headers.get('content-type') || '';

    if (!upstreamRes.ok) {
      const code =
        upstreamRes.status >= 400 && upstreamRes.status < 600
          ? upstreamRes.status
          : 502;
      sendJson(res, code, {
        error: `Каталог ikino.plus вернул ошибку (${upstreamRes.status})`,
      });
      return;
    }

    if (!contentType.includes('application/json')) {
      sendJson(res, 502, {
        error: 'Каталог ikino.plus вернул не-JSON ответ (возможно, временная защита или сбой).',
      });
      return;
    }

    const payload: unknown = await upstreamRes.json();
    sendJson(res, 200, payload, cacheHeader);
  } catch (err) {
    const isTimeout =
      err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    sendJson(res, isTimeout ? 504 : 502, {
      error: isTimeout
        ? 'Каталог ikino.plus отвечает слишком долго. Попробуйте ещё раз.'
        : 'Не удалось связаться с ikino.plus.',
    });
  }
}
