import {
  escapeHtml,
  getHeader,
  getSupabaseAdmin,
  isValidEmail,
  readJsonBody,
  sendJson,
  type NodeLikeRequest,
  type NodeLikeResponse,
} from '../_lib/supabaseServer.js';

const EMAIL_COOLDOWN_MS = 45 * 1000;
const IP_WINDOW_MS = 5 * 60 * 1000;
const IP_MAX_REQUESTS = 12;

const emailCooldowns = new Map<string, number>();
const ipHits = new Map<string, {count: number; resetAt: number}>();

function isRateLimited(email: string, ip: string): boolean {
  const now = Date.now();

  const lastEmail = emailCooldowns.get(email) ?? 0;
  if (now - lastEmail < EMAIL_COOLDOWN_MS) {
    return true;
  }

  if (ip) {
    const entry = ipHits.get(ip);
    if (!entry || now > entry.resetAt) {
      ipHits.set(ip, {count: 1, resetAt: now + IP_WINDOW_MS});
    } else if (entry.count >= IP_MAX_REQUESTS) {
      return true;
    } else {
      entry.count += 1;
    }
  }

  emailCooldowns.set(email, now);

  // Light opportunistic cleanup so maps stay small on warm instances
  if (emailCooldowns.size > 500) {
    for (const [key, ts] of emailCooldowns.entries()) {
      if (now - ts > EMAIL_COOLDOWN_MS * 2) emailCooldowns.delete(key);
    }
  }
  if (ipHits.size > 500) {
    for (const [key, val] of ipHits.entries()) {
      if (now > val.resetAt) ipHits.delete(key);
    }
  }

  return false;
}

function buildOtpEmailHtml(otp: string, greetingName: string): string {
  const safeOtp = escapeHtml(otp);
  const safeGreeting = greetingName
    ? `Здравствуйте, ${escapeHtml(greetingName)}!`
    : 'Здравствуйте!';

  return `
    <div style="background:#0f0f0f;color:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:32px 16px;">
      <div style="max-width:520px;margin:0 auto;background:#1a1a1a;border-radius:22px;padding:32px;border:1px solid #2b2b2b;">
        <p style="margin:0 0 18px;font-size:16px;font-weight:800;letter-spacing:0.01em;color:#ffe01b;">Кино Плюс</p>
        <h1 style="margin:0 0 12px;font-size:23px;line-height:1.25;color:#f5f5f5;">Ваш код для входа</h1>
        <p style="margin:0 0 22px;font-size:15px;line-height:1.6;color:#c8c8c8;">
          ${safeGreeting} Введите этот код на сайте, чтобы войти в аккаунт:
        </p>
        <div style="background:#0f0f0f;border:1px solid #333333;border-radius:16px;padding:20px 16px;text-align:center;">
          <span style="font-size:34px;font-weight:800;letter-spacing:0.28em;color:#ffe01b;font-variant-numeric:tabular-nums;">${safeOtp}</span>
        </div>
        <p style="margin:22px 0 0;font-size:13px;line-height:1.55;color:#8a8a8a;">
          Код действует ограниченное время. Никому не передавайте его. Если вы не запрашивали вход в Кино Плюс, просто проигнорируйте это письмо.
        </p>
      </div>
    </div>
  `;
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
    sendJson(res, 503, {error: 'Сервис входа временно не настроен'});
    return;
  }

  const resendKey = process.env.RESEND_API_KEY || '';
  const fromEmail =
    process.env.RESEND_FROM_EMAIL || 'Кино Плюс <hello@corpkn.com>';

  if (!resendKey) {
    sendJson(res, 503, {
      error: 'На сервере не настроен RESEND_API_KEY для отправки кода',
    });
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req, 16 * 1024);
  } catch {
    sendJson(res, 400, {error: 'Некорректные данные запроса'});
    return;
  }

  const email = String(body.email ?? '').trim().toLowerCase();
  const displayName = String(body.name ?? '').trim().slice(0, 60);

  if (!isValidEmail(email)) {
    sendJson(res, 400, {error: 'Укажите корректный адрес электронной почты'});
    return;
  }

  const clientIp =
    getHeader(req, 'x-forwarded-for').split(',')[0]?.trim() ||
    getHeader(req, 'x-real-ip').trim();

  if (isRateLimited(email, clientIp)) {
    sendJson(res, 429, {
      error: 'Слишком много запросов. Подождите минуту и попробуйте снова.',
    });
    return;
  }

  // Generate OTP via Supabase Admin API without triggering Supabase's built-in SMTP
  const {data: linkData, error: linkErr} = await supabase.auth.admin.generateLink({
    type: 'magiclink',
    email,
    options: displayName ? {data: {display_name: displayName}} : undefined,
  });

  const otp = linkData?.properties?.email_otp;
  if (linkErr || !otp) {
    sendJson(res, 502, {
      error: 'Не удалось создать код подтверждения. Попробуйте ещё раз.',
    });
    return;
  }

  const resendRes = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [email],
      subject: `Код для входа в Кино Плюс: ${otp}`,
      html: buildOtpEmailHtml(otp, displayName),
      text: `Ваш код для входа в Кино Плюс: ${otp}. Никому не передавайте этот код.`,
    }),
  });

  if (!resendRes.ok) {
    sendJson(res, 502, {
      error: 'Resend не смог доставить письмо. Проверьте RESEND_API_KEY и домен.',
    });
    return;
  }

  // Never return the OTP code or account existence details to the client
  sendJson(res, 200, {ok: true});
}
