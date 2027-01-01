import {
  getSupabaseAdmin,
  readJsonBody,
  sendJson,
  type NodeLikeRequest,
  type NodeLikeResponse,
} from '../_lib/supabaseServer.js';

export default async function handler(
  req: NodeLikeRequest,
  res: NodeLikeResponse
): Promise<void> {
  if (req.method !== 'POST' && req.method !== 'GET') {
    sendJson(res, 405, {error: 'Метод не поддерживается'});
    return;
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    sendJson(res, 503, {error: 'Сервис временно недоступен'});
    return;
  }

  let token = '';
  if (req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      token = String(body.token ?? '').trim();
    } catch {
      sendJson(res, 400, {error: 'Некорректные данные'});
      return;
    }
  } else {
    const rawUrl = req.url || '';
    const qIndex = rawUrl.indexOf('?');
    if (qIndex !== -1) {
      token = (new URLSearchParams(rawUrl.slice(qIndex + 1)).get('token') || '').trim();
    }
  }

  if (!/^[a-f0-9]{24,96}$/i.test(token)) {
    sendJson(res, 400, {error: 'Некорректная ссылка отписки'});
    return;
  }

  const {data, error} = await supabase
    .from('newsletter_subscribers')
    .update({status: 'unsubscribed', updated_at: new Date().toISOString()})
    .eq('unsubscribe_token', token)
    .select('email')
    .maybeSingle();

  if (error || !data) {
    sendJson(res, 404, {error: 'Подписка не найдена или уже отменена'});
    return;
  }

  sendJson(res, 200, {ok: true, email: data.email});
}
