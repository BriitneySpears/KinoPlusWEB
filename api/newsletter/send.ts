import {
  escapeHtml,
  getSiteOrigin,
  getSupabaseAdmin,
  readJsonBody,
  sanitizeHttpUrl,
  sendJson,
  verifyAdminRequest,
  type NodeLikeRequest,
  type NodeLikeResponse,
} from '../_lib/supabaseServer.js';

function buildBroadcastHtml(opts: {
  heading: string;
  bodyText: string;
  ctaLabel?: string;
  ctaUrl?: string | null;
  unsubscribeUrl: string;
}): string {
  const safeHeading = escapeHtml(opts.heading);
  const safeBody = escapeHtml(opts.bodyText).replace(/\n/g, '<br />');
  const safeUnsub = escapeHtml(opts.unsubscribeUrl);

  const ctaBlock =
    opts.ctaLabel && opts.ctaUrl
      ? `<div style="margin:28px 0 8px;">
          <a href="${escapeHtml(opts.ctaUrl)}" style="display:inline-block;background:#ffe01b;color:#0f0f0f;text-decoration:none;font-weight:700;font-size:15px;padding:13px 26px;border-radius:12px;">
            ${escapeHtml(opts.ctaLabel)}
          </a>
        </div>`
      : '';

  return `
    <div style="background:#0f0f0f;color:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:32px 16px;">
      <div style="max-width:580px;margin:0 auto;background:#1a1a1a;border-radius:20px;padding:32px;border:1px solid #2b2b2b;">
        <p style="margin:0 0 18px;font-size:15px;font-weight:800;letter-spacing:0.01em;color:#ffe01b;">Кино Плюс</p>
        <h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;color:#f5f5f5;">${safeHeading}</h1>
        <p style="margin:0;font-size:15.5px;line-height:1.68;color:#d0d0d0;">${safeBody}</p>
        ${ctaBlock}
        <hr style="border:none;border-top:1px solid #2a2a2a;margin:30px 0 18px;" />
        <p style="margin:0;font-size:12px;line-height:1.5;color:#7a7a7a;">
          Вы получили это письмо, потому что подписались на новинки Кино Плюс.
          <a href="${safeUnsub}" style="color:#a8a8a8;text-decoration:underline;">Отписаться от рассылки</a>
        </p>
      </div>
    </div>
  `;
}

export default async function handler(
  req: NodeLikeRequest,
  res: NodeLikeResponse
): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    sendJson(res, 503, {error: 'Не заданы переменные Supabase на сервере'});
    return;
  }

  // Strictly verify Supabase Bearer JWT and admin email allowlist
  const auth = await verifyAdminRequest(req, supabase);
  if (!auth.ok) {
    sendJson(res, auth.status, {error: auth.error});
    return;
  }

  if (req.method === 'GET') {
    const [{count: activeCount}, {count: totalCount}] = await Promise.all([
      supabase
        .from('newsletter_subscribers')
        .select('id', {count: 'exact', head: true})
        .eq('status', 'active'),
      supabase
        .from('newsletter_subscribers')
        .select('id', {count: 'exact', head: true}),
    ]);

    sendJson(res, 200, {
      ok: true,
      adminEmail: auth.email,
      activeSubscribers: activeCount ?? 0,
      totalSubscribers: totalCount ?? 0,
      resendConfigured: Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM_EMAIL),
    });
    return;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, {error: 'Метод не поддерживается'});
    return;
  }

  const resendKey = process.env.RESEND_API_KEY || '';
  const fromEmail = process.env.RESEND_FROM_EMAIL || '';
  if (!resendKey || !fromEmail) {
    sendJson(res, 503, {
      error: 'На сервере не настроены RESEND_API_KEY и RESEND_FROM_EMAIL',
    });
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 400, {error: 'Некорректное тело запроса'});
    return;
  }

  const subject = String(body.subject ?? '').trim().slice(0, 140);
  const heading = String(body.heading ?? '').trim().slice(0, 160);
  const text = String(body.text ?? '').trim().slice(0, 5000);
  const ctaLabel = String(body.ctaLabel ?? '').trim().slice(0, 60);
  const ctaUrl = sanitizeHttpUrl(body.ctaUrl);
  const testOnly = Boolean(body.testOnly);

  if (subject.length < 2 || heading.length < 2 || text.length < 5) {
    sendJson(res, 400, {
      error: 'Заполните тему, заголовок и текст письма',
    });
    return;
  }

  const siteOrigin = getSiteOrigin(req);

  if (testOnly) {
    const html = buildBroadcastHtml({
      heading,
      bodyText: text,
      ctaLabel: ctaLabel || undefined,
      ctaUrl,
      unsubscribeUrl: `${siteOrigin}/#/cookies`,
    });

    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [auth.email],
        subject: `[Тест] ${subject}`,
        html,
      }),
    });

    if (!resendRes.ok) {
      sendJson(res, 502, {error: 'Resend не смог отправить тестовое письмо'});
      return;
    }

    await supabase.from('admin_audit_logs').insert({
      admin_user_id: auth.userId,
      admin_email: auth.email,
      action: 'newsletter_test_send',
      subject,
      recipient_count: 1,
      test_only: true,
    });

    sendJson(res, 200, {ok: true, sent: 1, testOnly: true});
    return;
  }

  const {data: subscribers, error: subErr} = await supabase
    .from('newsletter_subscribers')
    .select('email, unsubscribe_token')
    .eq('status', 'active')
    .limit(1000);

  if (subErr) {
    sendJson(res, 500, {error: 'Не удалось получить список подписчиков'});
    return;
  }

  if (!subscribers || subscribers.length === 0) {
    sendJson(res, 200, {ok: true, sent: 0, message: 'Нет активных подписчиков'});
    return;
  }

  let sent = 0;
  const BATCH_SIZE = 50;

  for (let i = 0; i < subscribers.length; i += BATCH_SIZE) {
    const chunk = subscribers.slice(i, i + BATCH_SIZE);
    const messages = chunk.map((sub) => {
      const unsubUrl = `${siteOrigin}/#/unsubscribe?token=${encodeURIComponent(
        String(sub.unsubscribe_token)
      )}`;
      return {
        from: fromEmail,
        to: [String(sub.email)],
        subject,
        html: buildBroadcastHtml({
          heading,
          bodyText: text,
          ctaLabel: ctaLabel || undefined,
          ctaUrl,
          unsubscribeUrl: unsubUrl,
        }),
        headers: {
          'List-Unsubscribe': `<${unsubUrl}>`,
        },
      };
    });

    const batchRes = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(messages),
    });

    if (batchRes.ok) {
      sent += chunk.length;
    }
  }

  await supabase.from('admin_audit_logs').insert({
    admin_user_id: auth.userId,
    admin_email: auth.email,
    action: 'newsletter_broadcast',
    subject,
    recipient_count: sent,
    test_only: false,
  });

  sendJson(res, 200, {ok: true, sent, total: subscribers.length});
}
