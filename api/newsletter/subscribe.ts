import crypto from 'node:crypto';
import {
  escapeHtml,
  getSiteOrigin,
  getSupabaseAdmin,
  isValidEmail,
  readJsonBody,
  sendJson,
  type NodeLikeRequest,
  type NodeLikeResponse,
} from '../_lib/supabaseServer.js';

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
    sendJson(res, 503, {
      error: 'Подписка ещё настраивается (не заданы переменные Supabase).',
    });
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 400, {error: 'Некорректные данные'});
    return;
  }

  const email = String(body.email ?? '').trim().toLowerCase();
  if (!isValidEmail(email)) {
    sendJson(res, 400, {error: 'Укажите корректный адрес электронной почты'});
    return;
  }

  const token = crypto.randomBytes(24).toString('hex');
  const nowIso = new Date().toISOString();

  const describeDbError = (err: {code?: string; message?: string}): string => {
    const code = err.code || '';
    if (code === '42P01') {
      return 'Таблица newsletter_subscribers ещё не создана в базе данных.';
    }
    if (code === '42501') {
      return 'Нет прав на запись в базу — проверьте SUPABASE_SECRET_KEY (должен быть Secret key sb_secret_...).';
    }
    return 'Не удалось сохранить подписку';
  };

  const {data: existing, error: selectErr} = await supabase
    .from('newsletter_subscribers')
    .select('id, status, unsubscribe_token')
    .eq('email', email)
    .maybeSingle();

  if (selectErr) {
    console.error('newsletter_subscribers select failed', {
      code: selectErr.code,
      message: selectErr.message,
    });
    sendJson(res, 500, {error: describeDbError(selectErr)});
    return;
  }

  let unsubscribeToken = token;
  let wasAlreadyActive = false;

  if (existing) {
    unsubscribeToken = String(existing.unsubscribe_token || token);
    wasAlreadyActive = existing.status === 'active';
    const {error: updateErr} = await supabase
      .from('newsletter_subscribers')
      .update({
        status: 'active',
        unsubscribe_token: unsubscribeToken,
        updated_at: nowIso,
      })
      .eq('id', existing.id);

    if (updateErr) {
      console.error('newsletter_subscribers update failed', {
        code: updateErr.code,
        message: updateErr.message,
      });
      sendJson(res, 500, {error: describeDbError(updateErr)});
      return;
    }
  } else {
    const {error: insertErr} = await supabase
      .from('newsletter_subscribers')
      .insert({
        email,
        status: 'active',
        unsubscribe_token: token,
        created_at: nowIso,
        updated_at: nowIso,
      });

    if (insertErr) {
      console.error('newsletter_subscribers insert failed', {
        code: insertErr.code,
        message: insertErr.message,
      });
      sendJson(res, 500, {error: describeDbError(insertErr)});
      return;
    }
  }

  // Send welcome email via Resend if configured and subscriber wasn't already active
  const resendKey = process.env.RESEND_API_KEY || '';
  const fromEmail = process.env.RESEND_FROM_EMAIL || '';
  if (resendKey && fromEmail && !wasAlreadyActive) {
    const siteOrigin = getSiteOrigin(req);
    const unsubUrl = `${siteOrigin}/#/unsubscribe?token=${encodeURIComponent(unsubscribeToken)}`;
    const html = `
      <div style="background:#0f0f0f;color:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:32px 20px;">
        <div style="max-width:560px;margin:0 auto;background:#1a1a1a;border-radius:20px;padding:32px;border:1px solid #2a2a2a;">
          <h1 style="margin:0 0 12px;font-size:24px;color:#ffe01b;">Кино Плюс</h1>
          <p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#e5e5e5;">
            Вы подписались на рассылку новинок и подборок Кино Плюс.
          </p>
          <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#a8a8a8;">
            Мы будем присылать только свежие премьеры и интересные фильмы — без спама.
          </p>
          <a href="${escapeHtml(siteOrigin)}" style="display:inline-block;background:#ffe01b;color:#0f0f0f;text-decoration:none;font-weight:700;padding:12px 24px;border-radius:12px;">
            Открыть каталог
          </a>
          <p style="margin:28px 0 0;font-size:12px;color:#737373;">
            Если вы передумаете, <a href="${escapeHtml(unsubUrl)}" style="color:#a8a8a8;">отписаться можно в один клик</a>.
          </p>
        </div>
      </div>
    `;

    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [email],
        subject: 'Вы подписаны на Кино Плюс',
        html,
        headers: {
          'List-Unsubscribe': `<${unsubUrl}>`,
        },
      }),
    }).catch(() => undefined);
  }

  sendJson(res, 200, {ok: true, email, alreadyActive: wasAlreadyActive});
}
