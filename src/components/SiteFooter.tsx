import {useState, type FormEvent} from 'react';
import {ArrowUp, Check} from 'lucide-react';
import {BrandLogo} from './BrandLogo';
import type {InfoPageId} from '../data/legalPages';

interface SiteFooterProps {
  onHome: () => void;
  onGenres: () => void;
  onCatalog: () => void;
  onSaved: () => void;
  onOpenPage: (id: InfoPageId) => void;
}

const STORAGE_SUBSCRIBED_KEY = 'kinoplus_newsletter_email';

const SOCIAL_LINKS = [
  {
    id: 'telegram',
    label: 'Telegram',
    icon: (
      <svg viewBox="0 0 24 24" className="h-6 w-6 fill-current" aria-hidden="true">
        <path d="M21.9 4.6c.3-1.2-.5-1.7-1.5-1.3L2.7 10.1c-1.2.5-1.2 1.1-.2 1.4l4.5 1.4 10.5-6.6c.5-.3.9-.1.6.2l-8.5 7.7-.3 4.6c.5 0 .7-.2 1-.5l2.3-2.2 4.8 3.5c.9.5 1.5.2 1.7-.8l2.8-14.2z" />
      </svg>
    ),
  },
  {
    id: 'vk',
    label: 'ВКонтакте',
    icon: (
      <svg viewBox="0 0 24 24" className="h-6 w-6 fill-current" aria-hidden="true">
        <path d="M12.9 18.2c-6.2 0-9.7-4.2-9.9-11.2h3.1c.1 5.1 2.4 7.3 4.2 7.7V7h2.9v4.4c1.8-.2 3.6-2.2 4.2-4.4h2.9c-.5 2.7-2.5 4.7-3.9 5.5 1.4.7 3.7 2.4 4.6 5.7h-3.2c-.7-2.1-2.4-3.8-4.6-4v4h-.3z" />
      </svg>
    ),
  },
  {
    id: 'youtube',
    label: 'YouTube',
    icon: (
      <svg viewBox="0 0 24 24" className="h-6 w-6 fill-current" aria-hidden="true">
        <path d="M22.5 7.2a2.8 2.8 0 0 0-2-2C18.8 4.7 12 4.7 12 4.7s-6.8 0-8.5.5a2.8 2.8 0 0 0-2 2C1 8.9 1 12 1 12s0 3.1.5 4.8a2.8 2.8 0 0 0 2 2c1.7.5 8.5.5 8.5.5s6.8 0 8.5-.5a2.8 2.8 0 0 0 2-2c.5-1.7.5-4.8.5-4.8s0-3.1-.5-4.8zM9.8 15.1V8.9l5.7 3.1-5.7 3.1z" />
      </svg>
    ),
  },
  {
    id: 'tiktok',
    label: 'TikTok',
    icon: (
      <svg viewBox="0 0 24 24" className="h-6 w-6 fill-current" aria-hidden="true">
        <path d="M16.6 5.8a4.8 4.8 0 0 0 3.2 1.2V4a3.2 3.2 0 0 1-3.2-3h-3v13.1a2.6 2.6 0 1 1-1.8-2.5V8.5a5.6 5.6 0 1 0 4.8 5.6V8.2a7.7 7.7 0 0 0 4.4 1.4V6.6a4.8 4.8 0 0 1-4.4-.8z" />
      </svg>
    ),
  },
  {
    id: 'instagram',
    label: 'Instagram',
    icon: (
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.3" cy="6.7" r="1" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
];

export function SiteFooter({
  onHome,
  onGenres,
  onCatalog,
  onSaved,
  onOpenPage,
}: SiteFooterProps) {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [subscribedEmail, setSubscribedEmail] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_SUBSCRIBED_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [submitting, setSubmitting] = useState(false);
  const [socialNotice, setSocialNotice] = useState('');

  const handleSubscribe = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = email.trim().toLowerCase();
    if (!cleaned || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned)) {
      setError('Пожалуйста, введите корректную почту');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/newsletter/subscribe', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({email: cleaned}),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setError('Подписка заработает после публикации сайта на Vercel.');
        return;
      }

      const payload = (await res.json()) as {ok?: boolean; error?: string};
      if (!res.ok || !payload.ok) {
        setError(payload.error || 'Не удалось оформить подписку. Попробуйте позже.');
        return;
      }

      setSubscribedEmail(cleaned);
      setEmail('');
      try {
        localStorage.setItem(STORAGE_SUBSCRIBED_KEY, cleaned);
      } catch {
        // Ignore storage errors
      }
    } catch {
      setError('Нет связи с сервером. Попробуйте ещё раз позже.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSocialClick = (label: string) => {
    setSocialNotice(`Страница Кино Плюс в ${label} скоро откроется.`);
    window.setTimeout(() => {
      setSocialNotice((prev) => (prev.includes(label) ? '' : prev));
    }, 3200);
  };

  const scrollToTop = () => {
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  return (
    <footer className="mt-16 bg-[#000000] text-[#F5F5F5]">
      <div className="mx-auto max-w-[1280px] px-5 pb-12 pt-4 sm:px-8 sm:pt-6">
        {/* Yellow rounded newsletter / subscribe card */}
        <div className="rounded-[24px] bg-[#FFE01B] px-6 py-8 text-[#0F0F0F] sm:px-12 sm:py-10">
          <div className="mx-auto flex max-w-[1040px] flex-col gap-6 lg:flex-row lg:items-center lg:justify-between lg:gap-10">
            <h2
              className="font-display max-w-[340px] text-[22px] font-extrabold leading-[1.2] tracking-tight text-[#0F0F0F] sm:text-[26px]"
              style={{textWrap: 'balance'}}
            >
              Подпишитесь на новинки и подборки Кино Плюс!
            </h2>

            {subscribedEmail ? (
              <div className="flex flex-1 items-center gap-3 rounded-2xl bg-[#0F0F0F] px-5 py-4 text-sm text-[#F5F5F5] lg:max-w-[560px]">
                <Check className="h-5 w-5 shrink-0 text-[#FFE01B]" />
                <span className="min-w-0 truncate">
                  Вы подписаны на рассылку: <strong>{subscribedEmail}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSubscribedEmail('');
                    try {
                      localStorage.removeItem(STORAGE_SUBSCRIBED_KEY);
                    } catch {
                      // Ignore
                    }
                  }}
                  className="ml-auto shrink-0 cursor-pointer text-xs text-[#9A9A9A] underline hover:text-white"
                >
                  Изменить
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleSubscribe}
                className="flex w-full flex-col gap-3 sm:flex-row sm:items-center lg:max-w-[560px]"
                noValidate
              >
                <div className="flex-1">
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Введите вашу почту"
                    aria-label="Электронная почта для подписки"
                    className="h-[50px] w-full rounded-xl bg-white px-4 text-[15px] text-[#0F0F0F] placeholder:text-[#737373] focus:outline-none focus:ring-2 focus:ring-[#0F0F0F]"
                  />
                  {error && (
                    <p
                      className="mt-1.5 text-xs font-semibold text-[#7A1E00]"
                      role="alert"
                    >
                      {error}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="h-[50px] shrink-0 cursor-pointer whitespace-nowrap rounded-xl bg-[#1F1F1F] px-7 font-display text-[15px] font-bold text-white transition-colors duration-150 hover:bg-[#0F0F0F] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F0F0F] disabled:cursor-default disabled:opacity-70"
                >
                  {submitting ? 'Подписываем...' : 'Подписаться'}
                </button>
              </form>
            )}
          </div>

          <p className="mx-auto mt-6 max-w-[680px] text-center text-[13px] leading-relaxed text-[#0F0F0F]/80">
            Указывая почту, вы соглашаетесь получать письма с новинками от Кино
            Плюс. Подробнее в{' '}
            <button
              type="button"
              onClick={() => onOpenPage('terms')}
              className="cursor-pointer font-bold text-[#0F0F0F] underline decoration-[#0F0F0F]/40 underline-offset-2 hover:decoration-[#0F0F0F]"
            >
              Условиях использования
            </button>{' '}
            и{' '}
            <button
              type="button"
              onClick={() => onOpenPage('privacy')}
              className="cursor-pointer font-bold text-[#0F0F0F] underline decoration-[#0F0F0F]/40 underline-offset-2 hover:decoration-[#0F0F0F]"
            >
              Политике конфиденциальности
            </button>
            .
          </p>
        </div>

        {/* Centered social links row */}
        <div className="mt-14 flex flex-col items-center text-center">
          <h3 className="font-display text-[15px] font-bold tracking-wide text-[#FFE01B]">
            Мы в соцсетях
          </h3>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-6 sm:gap-8">
            {SOCIAL_LINKS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSocialClick(item.label)}
                aria-label={item.label}
                className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-[#F5F5F5] transition-colors duration-150 hover:text-[#FFE01B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE01B]"
              >
                {item.icon}
              </button>
            ))}
          </div>

          {socialNotice && (
            <p
              className="mt-3 text-xs text-[#9A9A9A]"
              role="status"
              aria-live="polite"
            >
              {socialNotice}
            </p>
          )}
        </div>

        {/* Two centered columns */}
        <div className="mx-auto mt-14 grid max-w-[680px] grid-cols-1 gap-12 text-center sm:grid-cols-2 sm:gap-16">
          <div>
            <h3 className="font-display text-[14.5px] font-bold tracking-wide text-[#FFE01B]">
              Кино Плюс
            </h3>
            <ul className="mt-4 flex flex-col gap-3 text-[13.5px] font-medium text-[#E5E5E5]">
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPage('about')}
                  className="cursor-pointer transition-colors hover:text-[#FFE01B]"
                >
                  О сервисе
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onHome}
                  className="cursor-pointer transition-colors hover:text-[#FFE01B]"
                >
                  Главная
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onGenres}
                  className="cursor-pointer transition-colors hover:text-[#FFE01B]"
                >
                  Жанры
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onCatalog}
                  className="cursor-pointer transition-colors hover:text-[#FFE01B]"
                >
                  Каталог
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onSaved}
                  className="cursor-pointer transition-colors hover:text-[#FFE01B]"
                >
                  Избранное
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPage('contacts')}
                  className="cursor-pointer transition-colors hover:text-[#FFE01B]"
                >
                  Контакты
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-display text-[14.5px] font-bold tracking-wide text-[#FFE01B]">
              Правовая информация
            </h3>
            <ul className="mt-4 flex flex-col gap-3 text-[13.5px] font-medium text-[#E5E5E5]">
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPage('privacy')}
                  className="cursor-pointer transition-colors hover:text-[#FFE01B]"
                >
                  Политика конфиденциальности
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPage('cookies')}
                  className="cursor-pointer transition-colors hover:text-[#FFE01B]"
                >
                  Настройки cookie
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPage('terms')}
                  className="cursor-pointer transition-colors hover:text-[#FFE01B]"
                >
                  Условия использования
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPage('billing')}
                  className="cursor-pointer transition-colors hover:text-[#FFE01B]"
                >
                  Подписка и оплата
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPage('rights')}
                  className="cursor-pointer transition-colors hover:text-[#FFE01B]"
                >
                  Правообладателям
                </button>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom centered wordmark and copyright */}
        <div className="relative mt-14 flex flex-col items-center text-center">
          <BrandLogo onClick={onHome} className="h-7 sm:h-8" />
          <p className="mt-3 text-[12px] text-[#9A9A9A]">
            Кино Плюс — онлайн-кинотеатр с фильмами и сериалами
          </p>
          <p className="mt-1 text-[12px] text-[#737373]">
            © 2027 Кино Плюс. Все права защищены.
          </p>

          <button
            type="button"
            onClick={scrollToTop}
            aria-label="Наверх"
            className="mt-6 flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl bg-white text-[#0F0F0F] transition-colors hover:bg-[#FFE01B] sm:absolute sm:bottom-0 sm:right-0 sm:mt-0"
          >
            <ArrowUp className="h-5 w-5" />
          </button>
        </div>
      </div>
    </footer>
  );
}
