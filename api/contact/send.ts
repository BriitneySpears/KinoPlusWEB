import {
  escapeHtml,
  getHeader,
  isValidEmail,
  readJsonBody,
  sendJson,
  type NodeLikeRequest,
  type NodeLikeResponse,
} from '../_lib/supabaseServer.js';

const COOPERATION_TOPICS = new Set([
  'Реклама и сотрудничество',
  'Правообладателям',
  'Предложения и партнёрство',
]);

const IP_WINDOW_MS = 10 * 60 * 1000;
const IP_MAX_MESSAGES = 5;
const ipRateMap = new Map<string, {count: number; resetAt: number}>();

function isRateLimited(ip: string): boolean {
  if (!ip) return false;
  const now = Date.now();
  const entry = ipRateMap.get(ip);
  if (!entry || now > entry.resetAt) {
    ipRateMap.set(ip, {count: 1, resetAt: now + IP_WINDOW_MS});
    if (ipRateMap.size > 500) {
      for (const [k, v] of ipRateMap.entries()) {
        if (now > v.resetAt) ipRateMap.delete(k);
      }
    }
    return false;
  }
  if (entry.count >= IP_MAX_MESSAGES) return true;
  entry.count += 1;
  return false;
}

export default async function handler(
  req: NodeLikeRequest,
  res: NodeLikeResponse
): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, {error: 'Метод не поддерживается'});
    return;
  }

  const resendKey = process.env.RESEND_API_KEY || '';
  const fromEmail =
    process.env.RESEND_FROM_EMAIL || 'Кино Плюс <hello@corpkn.com>';

  if (!resendKey) {
    sendJson(res, 503, {
      error: 'Отправка сообщений временно недоступна.',
    });
    return;
  }

  const clientIp =
    getHeader(req, 'x-forwarded-for').split(',')[0]?.trim() ||
    getHeader(req, 'x-real-ip').trim();

  if (isRateLimited(clientIp)) {
    sendJson(res, 429, {
      error: 'Слишком много обращений. Подождите немного и попробуйте снова.',
    });
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req, 32 * 1024);
  } catch {
    sendJson(res, 400, {error: 'Некорректные данные запроса'});
    return;
  }

  const name = String(body.name ?? '').trim().slice(0, 80);
  const email = String(body.email ?? '').trim().toLowerCase();
  const topic = String(body.topic ?? 'Поддержка пользователей').trim().slice(0, 80);
  const message = String(body.message ?? '').trim().slice(0, 4000);

  if (!isValidEmail(email)) {
    sendJson(res, 400, {error: 'Укажите корректный адрес электронной почты'});
    return;
  }

  if (message.length < 10) {
    sendJson(res, 400, {
      error: 'Напишите сообщение хотя бы из нескольких слов',
    });
    return;
  }

  const recipient = COOPERATION_TOPICS.has(topic)
    ? 'cooperation@corpkn.com'
    : 'hello@corpkn.com';

  const safeName = name ? escapeHtml(name) : 'Не указано';
  const safeEmail = escapeHtml(email);
  const safeTopic = escapeHtml(topic);
  const safeMessage = escapeHtml(message).replace(/\n/g, '<br />');

  const html = `
    <div style="background:#0f0f0f;color:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:32px 16px;">
      <div style="max-width:580px;margin:0 auto;background:#1a1a1a;border-radius:20px;padding:32px;border:1px solid #2b2b2b;">
        <p style="margin:0 0 16px;font-size:15px;font-weight:800;color:#ffe01b;">Кино Плюс · Обратная связь</p>
        <h1 style="margin:0 0 20px;font-size:21px;line-height:1.3;color:#f5f5f5;">${safeTopic}</h1>
        <table style="width:100%;border-collapse:collapse;margin-bottom:20px;font-size:14px;">
          <tr>
            <td style="padding:6px 0;color:#9a9a9a;width:110px;">Имя:</td>
            <td style="padding:6px 0;color:#f5f5f5;">${safeName}</td>
          </tr>
          <tr>
            <td style="padding:6px 0;color:#9a9a9a;">Почта:</td>
            <td style="padding:6px 0;color:#f5f5f5;">${safeEmail}</td>
          </tr>
          <tr>
            <td style="padding:6px 0;color:#9a9a9a;">Получатель:</td>
            <td style="padding:6px 0;color:#d0d0d0;">${escapeHtml(recipient)}</td>
          </tr>
        </table>
        <div style="background:#0f0f0f;border:1px solid #2c2c2c;border-radius:14px;padding:18px;font-size:15px;line-height:1.65;color:#e5e5e5;">
          ${safeMessage}
        </div>
      </div>
    </div>
  `;

  const resendRes = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [recipient],
      reply_to: email,
      subject: `[Кино Плюс] ${topic} — ${name || email}`,
      html,
      text: `Тема: ${topic}\nИмя: ${name || 'Не указано'}\nПочта: ${email}\n\n${message}`,
    }),
  });

  if (!resendRes.ok) {
    console.error('contact form resend failed', {status: resendRes.status});
    sendJson(res, 502, {
      error: 'Не удалось доставить сообщение. Попробуйте позже.',
    });
    return;
  }

  sendJson(res, 200, {ok: true});
}
