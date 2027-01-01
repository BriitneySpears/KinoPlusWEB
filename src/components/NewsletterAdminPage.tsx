import {useCallback, useEffect, useState, type FormEvent} from 'react';
import {
  ArrowLeft,
  Check,
  Loader2,
  Mail,
  Send,
  ShieldAlert,
  Users,
} from 'lucide-react';
import {isSupabaseConfigured, supabase} from '../lib/supabaseClient';

interface NewsletterAdminPageProps {
  userEmail: string | null;
  onBack: () => void;
  onOpenAuth: () => void;
}

interface AdminStats {
  adminEmail: string;
  activeSubscribers: number;
  totalSubscribers: number;
  resendConfigured: boolean;
}

export function NewsletterAdminPage({
  userEmail,
  onBack,
  onOpenAuth,
}: NewsletterAdminPageProps) {
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);

  const [subject, setSubject] = useState('');
  const [heading, setHeading] = useState('');
  const [text, setText] = useState('');
  const [ctaLabel, setCtaLabel] = useState('');
  const [ctaUrl, setCtaUrl] = useState('');

  const [sending, setSending] = useState(false);
  const [confirmingBroadcast, setConfirmingBroadcast] = useState(false);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  const loadStats = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      setStats(null);
      setAccessError(
        'Переменные Supabase ещё не настроены в окружении. Добавьте их на Vercel и обновите деплой.'
      );
      setErrorStatus(503);
      return;
    }

    setLoading(true);
    setAccessError(null);
    setErrorStatus(null);

    try {
      const {data: sessionData} = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        setStats(null);
        setAccessError('Войдите в аккаунт администратора, чтобы управлять рассылкой.');
        setErrorStatus(401);
        return;
      }

      const res = await fetch('/api/newsletter/send', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setStats(null);
        setAccessError(
          'Серверный маршрут рассылки доступен после деплоя на Vercel.'
        );
        setErrorStatus(404);
        return;
      }

      const payload = (await res.json()) as Partial<AdminStats> & {
        error?: string;
      };

      if (!res.ok) {
        setStats(null);
        setAccessError(payload.error || 'Не удалось проверить доступ к рассылке.');
        setErrorStatus(res.status);
        return;
      }

      setStats({
        adminEmail: String(payload.adminEmail ?? userEmail ?? ''),
        activeSubscribers: Number(payload.activeSubscribers ?? 0),
        totalSubscribers: Number(payload.totalSubscribers ?? 0),
        resendConfigured: Boolean(payload.resendConfigured),
      });
    } catch {
      setStats(null);
      setAccessError('Не удалось связаться с сервером рассылки. Попробуйте позже.');
      setErrorStatus(500);
    } finally {
      setLoading(false);
    }
  }, [userEmail]);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  const sendCampaign = async (testOnly: boolean) => {
    setActionError('');
    setActionSuccess('');

    const cleanSubject = subject.trim();
    const cleanHeading = heading.trim();
    const cleanText = text.trim();
    const cleanCtaLabel = ctaLabel.trim();
    const cleanCtaUrl = ctaUrl.trim();

    if (cleanSubject.length < 2 || cleanHeading.length < 2 || cleanText.length < 5) {
      setActionError('Заполните тему письма, заголовок и текст сообщения.');
      return;
    }

    if (cleanCtaUrl && !/^https?:\/\//i.test(cleanCtaUrl)) {
      setActionError('Ссылка для кнопки должна начинаться с https:// или http://');
      return;
    }

    if (!supabase) return;

    setSending(true);
    try {
      const {data: sessionData} = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        setActionError('Сессия истекла. Войдите в аккаунт снова.');
        return;
      }

      const res = await fetch('/api/newsletter/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          subject: cleanSubject,
          heading: cleanHeading,
          text: cleanText,
          ctaLabel: cleanCtaLabel || undefined,
          ctaUrl: cleanCtaUrl || undefined,
          testOnly,
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        error?: string;
        sent?: number;
        total?: number;
        message?: string;
      };

      if (!res.ok) {
        setActionError(payload.error || 'Не удалось отправить рассылку.');
        return;
      }

      setConfirmingBroadcast(false);
      if (testOnly) {
        setActionSuccess(
          `Тестовое письмо отправлено на ${stats?.adminEmail || userEmail || 'вашу почту'}.`
        );
      } else if (payload.message) {
        setActionSuccess(payload.message);
      } else {
        setActionSuccess(
          `Рассылка завершена: отправлено ${payload.sent ?? 0} из ${payload.total ?? 0}.`
        );
      }
      void loadStats();
    } catch {
      setActionError('Ошибка сети при отправке писем. Попробуйте ещё раз.');
    } finally {
      setSending(false);
    }
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    setActionError('');
    setActionSuccess('');
    if (subject.trim().length < 2 || heading.trim().length < 2 || text.trim().length < 5) {
      setActionError('Заполните тему письма, заголовок и текст сообщения.');
      return;
    }
    if (ctaUrl.trim() && !/^https?:\/\//i.test(ctaUrl.trim())) {
      setActionError('Ссылка для кнопки должна начинаться с https:// или http://');
      return;
    }
    setConfirmingBroadcast(true);
  };

  return (
    <div className="mx-auto max-w-[780px] px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-[#9A9A9A] transition-colors hover:text-[#FFE01B] focus:outline-none focus-visible:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        Назад к каталогу
      </button>

      <header className="mt-8 border-b border-white/[0.08] pb-7">
        <div className="flex items-center gap-3">
          <Mail className="h-6 w-6 text-[#FFE01B]" aria-hidden="true" />
          <h1 className="font-display text-[clamp(1.75rem,3vw,2.4rem)] font-extrabold tracking-tight text-[#F5F5F5]">
            Управление рассылкой
          </h1>
        </div>
        <p className="mt-2.5 text-[15px] leading-relaxed text-[#9A9A9A]">
          Отправляйте подборки и премьеры активным подписчикам Кино Плюс через Resend.
        </p>
      </header>

      {loading ? (
        <div className="mt-10 flex items-center justify-center gap-3 rounded-[24px] border border-white/[0.08] bg-[#1A1A1A] px-6 py-16 text-sm text-[#9A9A9A]">
          <Loader2 className="h-5 w-5 animate-spin text-[#FFE01B]" />
          Проверяем доступ...
        </div>
      ) : accessError || !stats ? (
        <div className="mt-10 flex flex-col items-center rounded-[24px] border border-white/[0.08] bg-[#1A1A1A] px-6 py-14 text-center">
          <ShieldAlert className="h-8 w-8 text-[#FFE01B]" aria-hidden="true" />
          <p className="mt-4 font-display text-lg font-bold text-[#F5F5F5]">
            {errorStatus === 401
              ? 'Требуется вход в аккаунт'
              : errorStatus === 403
                ? 'Доступ ограничен'
                : 'Рассылка недоступна'}
          </p>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-[#9A9A9A]">
            {accessError}
          </p>
          {errorStatus === 403 && userEmail && (
            <p className="mt-3 text-xs text-[#7F7F7F]">
              Текущий аккаунт: <span className="text-[#D4D4D4]">{userEmail}</span>. Добавьте его в переменную <code className="text-[#FFE01B]">NEWSLETTER_ADMIN_EMAILS</code>.
            </p>
          )}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {errorStatus === 401 && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="cursor-pointer rounded-2xl bg-[#FFE01B] px-6 py-3 font-display text-sm font-bold text-[#0F0F0F] hover:bg-[#FFEB47]"
              >
                Войти по почте
              </button>
            )}
            <button
              type="button"
              onClick={onBack}
              className="cursor-pointer rounded-2xl bg-[#262626] px-6 py-3 text-sm font-medium text-[#F5F5F5] hover:bg-[#323232]"
            >
              Вернуться в каталог
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-8 space-y-8">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-[20px] border border-white/[0.08] bg-[#1A1A1A] p-5">
              <div className="flex items-center gap-2 text-xs font-medium text-[#9A9A9A]">
                <Users className="h-4 w-4 text-[#FFE01B]" aria-hidden="true" />
                Активные подписчики
              </div>
              <p className="mt-2 font-display text-3xl font-extrabold text-[#F5F5F5] tabular-nums">
                {stats.activeSubscribers}
              </p>
              <p className="mt-1 text-xs text-[#7F7F7F] tabular-nums">
                Всего записей в базе: {stats.totalSubscribers}
              </p>
            </div>

            <div className="rounded-[20px] border border-white/[0.08] bg-[#1A1A1A] p-5">
              <div className="text-xs font-medium text-[#9A9A9A]">
                Отправка через Resend
              </div>
              <p
                className={`mt-2 font-display text-xl font-bold ${
                  stats.resendConfigured ? 'text-[#FFE01B]' : 'text-[#F5F5F5]'
                }`}
              >
                {stats.resendConfigured ? 'Готово к отправке' : 'Нужны переменные'}
              </p>
              <p className="mt-1 truncate text-xs text-[#7F7F7F]">
                {stats.resendConfigured
                  ? `Администратор: ${stats.adminEmail}`
                  : 'Добавьте RESEND_API_KEY и RESEND_FROM_EMAIL'}
              </p>
            </div>
          </div>

          <form
            onSubmit={handleFormSubmit}
            className="rounded-[24px] border border-white/[0.08] bg-[#1A1A1A] p-6 sm:p-8"
            noValidate
          >
            <h2 className="font-display text-xl font-bold text-[#F5F5F5]">
              Новое письмо
            </h2>

            <div className="mt-6 space-y-5">
              <div>
                <label
                  htmlFor="newsletter-subject"
                  className="mb-1.5 block text-xs font-medium text-[#A8A8A8]"
                >
                  Тема письма (в списке входящих)
                </label>
                <input
                  id="newsletter-subject"
                  type="text"
                  maxLength={140}
                  value={subject}
                  onChange={(e) => {
                    setSubject(e.target.value);
                    setConfirmingBroadcast(false);
                  }}
                  placeholder="Например: Новые фильмы недели на Кино Плюс"
                  className="h-12 w-full rounded-xl border border-white/[0.08] bg-[#242424] px-4 text-[15px] text-[#F5F5F5] placeholder:text-[#6E6E6E] focus:border-[#FFE01B] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="newsletter-heading"
                  className="mb-1.5 block text-xs font-medium text-[#A8A8A8]"
                >
                  Заголовок внутри письма
                </label>
                <input
                  id="newsletter-heading"
                  type="text"
                  maxLength={160}
                  value={heading}
                  onChange={(e) => {
                    setHeading(e.target.value);
                    setConfirmingBroadcast(false);
                  }}
                  placeholder="Например: Что посмотреть в эти выходные"
                  className="h-12 w-full rounded-xl border border-white/[0.08] bg-[#242424] px-4 text-[15px] text-[#F5F5F5] placeholder:text-[#6E6E6E] focus:border-[#FFE01B] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="newsletter-text"
                  className="mb-1.5 block text-xs font-medium text-[#A8A8A8]"
                >
                  Текст письма
                </label>
                <textarea
                  id="newsletter-text"
                  rows={6}
                  maxLength={5000}
                  value={text}
                  onChange={(e) => {
                    setText(e.target.value);
                    setConfirmingBroadcast(false);
                  }}
                  placeholder="Напишите короткую подборку или анонс премьер..."
                  className="w-full resize-y rounded-xl border border-white/[0.08] bg-[#242424] px-4 py-3 text-[15px] leading-relaxed text-[#F5F5F5] placeholder:text-[#6E6E6E] focus:border-[#FFE01B] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="newsletter-cta-label"
                    className="mb-1.5 block text-xs font-medium text-[#A8A8A8]"
                  >
                    Текст кнопки (необязательно)
                  </label>
                  <input
                    id="newsletter-cta-label"
                    type="text"
                    maxLength={60}
                    value={ctaLabel}
                    onChange={(e) => setCtaLabel(e.target.value)}
                    placeholder="Смотреть подборку"
                    className="h-11 w-full rounded-xl border border-white/[0.08] bg-[#242424] px-4 text-sm text-[#F5F5F5] placeholder:text-[#6E6E6E] focus:border-[#FFE01B] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="newsletter-cta-url"
                    className="mb-1.5 block text-xs font-medium text-[#A8A8A8]"
                  >
                    Ссылка кнопки (необязательно)
                  </label>
                  <input
                    id="newsletter-cta-url"
                    type="url"
                    value={ctaUrl}
                    onChange={(e) => setCtaUrl(e.target.value)}
                    placeholder="https://corpkn.com"
                    className="h-11 w-full rounded-xl border border-white/[0.08] bg-[#242424] px-4 text-sm text-[#F5F5F5] placeholder:text-[#6E6E6E] focus:border-[#FFE01B] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {actionError && (
              <p className="mt-5 text-sm text-[#FFB4A2]" role="alert">
                {actionError}
              </p>
            )}

            {actionSuccess && (
              <div
                className="mt-5 flex items-center gap-2.5 rounded-xl bg-[#242424] px-4 py-3 text-sm text-[#F5F5F5]"
                role="status"
              >
                <Check className="h-4 w-4 shrink-0 text-[#FFE01B]" />
                <span>{actionSuccess}</span>
              </div>
            )}

            {confirmingBroadcast ? (
              <div className="mt-6 rounded-2xl border border-[#FFE01B]/35 bg-[#242424] p-4">
                <p className="text-sm leading-relaxed text-[#F5F5F5]">
                  Отправить письмо <strong>{stats.activeSubscribers}</strong>{' '}
                  активным подписчикам? Отменить отправку после запуска нельзя.
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => void sendCampaign(false)}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#FFE01B] px-5 py-2.5 font-display text-sm font-bold text-[#0F0F0F] hover:bg-[#FFEB47] disabled:opacity-60"
                  >
                    {sending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    Подтвердить отправку
                  </button>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => setConfirmingBroadcast(false)}
                    className="cursor-pointer rounded-xl bg-[#303030] px-5 py-2.5 text-sm font-medium text-[#E5E5E5] hover:bg-[#3A3A3A]"
                  >
                    Отмена
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-7 flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={sending || !stats.resendConfigured}
                  onClick={() => void sendCampaign(true)}
                  className="cursor-pointer rounded-xl border border-white/[0.1] bg-[#242424] px-5 py-3 text-sm font-semibold text-[#F5F5F5] transition-colors hover:bg-[#303030] disabled:opacity-50"
                >
                  {sending ? 'Отправляем...' : 'Отправить тест себе'}
                </button>
                <button
                  type="submit"
                  disabled={sending || !stats.resendConfigured || stats.activeSubscribers === 0}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#FFE01B] px-6 py-3 font-display text-sm font-bold text-[#0F0F0F] transition-colors hover:bg-[#FFEB47] disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  Отправить всем подписчикам
                </button>
              </div>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
