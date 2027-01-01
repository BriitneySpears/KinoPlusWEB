import 'dotenv/config';
import express, {type Request, type Response} from 'express';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const UPSTREAM_BASE = 'https://ikino.plus/api';
const UPSTREAM_TIMEOUT_MS = 15000;
const USER_AGENT = 'Mozilla/5.0';

const ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const KP_ID_RE = /^\d{1,12}$/;
const IMDB_ID_RE = /^tt\d{4,12}$/;
const ALLOWED_TYPES = new Set(['all', 'movie', 'tv', 'site']);
const ALLOWED_MEDIA_TYPES = new Set(['movie', 'tv']);

interface CacheEntry {
  data: unknown;
  expiresAt: number;
}

const MAX_CACHE_ENTRIES = 200;
const proxyCache = new Map<string, CacheEntry>();

function getCached(key: string): unknown | null {
  const entry = proxyCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    proxyCache.delete(key);
    return null;
  }
  return entry.data;
}

function setCached(key: string, data: unknown, ttlMs: number): void {
  if (proxyCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = proxyCache.keys().next().value;
    if (oldestKey) proxyCache.delete(oldestKey);
  }
  proxyCache.set(key, {data, expiresAt: Date.now() + ttlMs});
}

function clampInt(raw: unknown, fallback: number, min: number, max: number): number {
  const parsed = Number.parseInt(String(raw ?? ''), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

function singleQueryString(raw: unknown): string {
  if (typeof raw === 'string') return raw.trim();
  if (Array.isArray(raw) && typeof raw[0] === 'string') return raw[0].trim();
  return '';
}

async function fetchUpstreamJson(
  upstreamPath: string,
  params: URLSearchParams,
  ttlMs: number,
  res: Response
): Promise<void> {
  const query = params.toString();
  const targetUrl = new URL(`${UPSTREAM_BASE}/${upstreamPath}${query ? `?${query}` : ''}`);

  // Strict origin confinement check
  if (targetUrl.origin !== 'https://ikino.plus' || !targetUrl.pathname.startsWith('/api/')) {
    res.status(400).json({error: 'Недопустимый путь запроса'});
    return;
  }

  const cacheKey = targetUrl.toString();
  const cached = getCached(cacheKey);
  if (cached !== null) {
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.json(cached);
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
      res.status(upstreamRes.status >= 400 && upstreamRes.status < 600 ? upstreamRes.status : 502).json({
        error: 'Внешний каталог временно недоступен',
      });
      return;
    }

    if (!contentType.includes('application/json')) {
      res.status(502).json({error: 'Внешний каталог вернул некорректный ответ'});
      return;
    }

    const payload: unknown = await upstreamRes.json();
    setCached(cacheKey, payload, ttlMs);
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.json(payload);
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

async function createServer() {
  const app = express();
  app.disable('x-powered-by');

  // Health check matching Vercel function
  app.get('/api/kino/health', (_req: Request, res: Response) => {
    res.json({ok: true, service: 'kino-plus-proxy', upstream: 'ikino.plus'});
  });

  // Strictly allowlisted open endpoints (no API keys, no tokens)
  app.get('/api/kino/ext/search', async (req: Request, res: Response) => {
    const q = singleQueryString(req.query.q);
    if (q.length < 2) {
      res.json({items: [], enabled: true});
      return;
    }
    const limit = clampInt(req.query.limit, 30, 1, 60);
    const params = new URLSearchParams({q: q.slice(0, 120), limit: String(limit)});
    await fetchUpstreamJson('ext/search', params, 2 * 60 * 1000, res);
  });

  app.get('/api/kino/ext/item/:id', async (req: Request, res: Response) => {
    const id = String(req.params.id ?? '').trim();
    if (!ID_RE.test(id)) {
      res.status(400).json({error: 'Некорректный идентификатор'});
      return;
    }
    await fetchUpstreamJson(`ext/item/${encodeURIComponent(id)}`, new URLSearchParams(), 5 * 60 * 1000, res);
  });

  app.get('/api/kino/ext/resolve', async (req: Request, res: Response) => {
    const kpId = singleQueryString(req.query.kp_id);
    const imdbId = singleQueryString(req.query.imdb_id);
    const params = new URLSearchParams();
    if (kpId && KP_ID_RE.test(kpId)) params.set('kp_id', kpId);
    if (imdbId && IMDB_ID_RE.test(imdbId)) params.set('imdb_id', imdbId);
    if (!params.toString()) {
      res.status(400).json({found: false, alt_player: null, error: 'Укажите kp_id или imdb_id'});
      return;
    }
    await fetchUpstreamJson('ext/resolve', params, 2 * 60 * 1000, res);
  });

  app.get('/api/kino/ext/meta', async (req: Request, res: Response) => {
    const kpId = singleQueryString(req.query.kp_id);
    const imdbId = singleQueryString(req.query.imdb_id);
    const mediaType = singleQueryString(req.query.media_type);
    const params = new URLSearchParams();
    if (kpId && KP_ID_RE.test(kpId)) params.set('kp_id', kpId);
    if (imdbId && IMDB_ID_RE.test(imdbId)) params.set('imdb_id', imdbId);
    if (mediaType && ALLOWED_MEDIA_TYPES.has(mediaType)) {
      params.set('media_type', mediaType);
    }
    if (!params.has('kp_id') && !params.has('imdb_id')) {
      res.status(400).json({found: false, seasons: [], voiceovers: []});
      return;
    }
    await fetchUpstreamJson('ext/meta', params, 5 * 60 * 1000, res);
  });

  app.get('/api/kino/metadata/trending', async (req: Request, res: Response) => {
    const rawType = singleQueryString(req.query.type) || 'all';
    const type = ALLOWED_TYPES.has(rawType) ? rawType : 'all';
    const page = clampInt(req.query.page, 1, 1, 500);
    const params = new URLSearchParams({type, page: String(page)});
    await fetchUpstreamJson('metadata/trending', params, 5 * 60 * 1000, res);
  });

  app.get('/api/kino/metadata/search', async (req: Request, res: Response) => {
    const q = singleQueryString(req.query.q);
    if (q.length < 2) {
      res.json({items: [], page: 1, total_pages: 1, total_results: 0});
      return;
    }
    const rawType = singleQueryString(req.query.type) || 'all';
    const type = ALLOWED_TYPES.has(rawType) ? rawType : 'all';
    const page = clampInt(req.query.page, 1, 1, 500);
    const params = new URLSearchParams({
      q: q.slice(0, 120),
      type,
      page: String(page),
    });
    await fetchUpstreamJson('metadata/search', params, 2 * 60 * 1000, res);
  });

  app.get('/api/kino/metadata/item/:id', async (req: Request, res: Response) => {
    const id = String(req.params.id ?? '').trim();
    if (!ID_RE.test(id)) {
      res.status(400).json({error: 'Некорректный идентификатор'});
      return;
    }
    await fetchUpstreamJson(`metadata/item/${encodeURIComponent(id)}`, new URLSearchParams(), 5 * 60 * 1000, res);
  });

  // Catch-all for unknown /api/kino routes
  app.all('/api/kino/*', (_req: Request, res: Response) => {
    res.status(404).json({error: 'Маршрут не найден'});
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Кино Плюс server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
