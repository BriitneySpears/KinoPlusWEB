import {createClient, type SupabaseClient} from '@supabase/supabase-js';

export interface NodeLikeRequest {
  method?: string;
  url?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
}

export interface NodeLikeResponse {
  statusCode?: number;
  setHeader: (name: string, value: string) => void;
  end?: (chunk?: string) => void;
  status?: (code: number) => NodeLikeResponse;
  json?: (body: unknown) => void;
}

export function sendJson(
  res: NodeLikeResponse,
  statusCode: number,
  body: unknown
): void {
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

export async function readJsonBody(
  req: NodeLikeRequest,
  maxBytes = 256 * 1024
): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    return JSON.parse(req.body) as Record<string, unknown>;
  }
  if (typeof req.on !== 'function') {
    return {};
  }

  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks: string[] = [];
    req.on?.('data', (chunk: unknown) => {
      const str =
        typeof chunk === 'string'
          ? chunk
          : chunk instanceof Uint8Array
            ? new TextDecoder().decode(chunk)
            : '';
      total += str.length;
      if (total > maxBytes) {
        reject(new Error('Body too large'));
        return;
      }
      chunks.push(str);
    });
    req.on?.('end', () => {
      const raw = chunks.join('').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        const parsed: unknown = JSON.parse(raw);
        resolve(
          parsed && typeof parsed === 'object' && !Array.isArray(parsed)
            ? (parsed as Record<string, unknown>)
            : {}
        );
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on?.('error', reject);
  });
}

export function getSupabaseAdmin(): SupabaseClient | null {
  const url =
    process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
  // Support new Supabase Secret Key (sb_secret_...) with fallback to legacy name
  const secretKey =
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    '';
  if (!url || !secretKey) return null;
  return createClient(url, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export function getHeader(
  req: NodeLikeRequest,
  name: string
): string {
  const target = name.toLowerCase();
  const headers = req.headers || {};
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) {
      return Array.isArray(v) ? String(v[0] ?? '') : String(v ?? '');
    }
  }
  return '';
}

export function isValidEmail(email: string): boolean {
  if (email.length < 5 || email.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

export function sanitizeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

export function escapeHtml(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function getAdminEmailSet(): Set<string> {
  const raw = process.env.NEWSLETTER_ADMIN_EMAILS || '';
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

export async function verifyAdminRequest(
  req: NodeLikeRequest,
  supabase: SupabaseClient
): Promise<{ok: true; email: string} | {ok: false; status: number; error: string}> {
  const authHeader = getHeader(req, 'authorization');
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  if (!match) {
    return {ok: false, status: 401, error: 'Требуется авторизация'};
  }
  const token = match[1].trim();
  const {data, error} = await supabase.auth.getUser(token);
  if (error || !data?.user?.email) {
    return {ok: false, status: 401, error: 'Недействительная сессия'};
  }
  const userEmail = data.user.email.toLowerCase();
  const admins = getAdminEmailSet();
  if (admins.size === 0 || !admins.has(userEmail)) {
    return {
      ok: false,
      status: 403,
      error: 'У этого аккаунта нет прав на отправку рассылок',
    };
  }
  return {ok: true, email: userEmail};
}

export function getSiteOrigin(req: NodeLikeRequest): string {
  const envUrl = sanitizeHttpUrl(process.env.APP_URL);
  if (envUrl) return envUrl.replace(/\/+$/, '');
  const proto = getHeader(req, 'x-forwarded-proto') || 'https';
  const host = getHeader(req, 'x-forwarded-host') || getHeader(req, 'host');
  if (host) {
    const candidate = sanitizeHttpUrl(`${proto}://${host}`);
    if (candidate) return candidate.replace(/\/+$/, '');
  }
  return 'https://corpkn.com';
}
