import {useState, type FormEvent} from 'react';
import {ArrowLeft, Check} from 'lucide-react';
import {INFO_PAGES, type InfoPageId} from '../data/legalPages';

interface InfoPageViewProps {
  pageId: InfoPageId;
  onBackToCatalog: () => void;
}

const STORAGE_COOKIES_KEY = 'kinoplus_cookie_prefs';

interface CookiePrefs {
  essential: boolean;
  functional: boolean;
  analytics: boolean;
}

export function InfoPageView({pageId, onBackToCatalog}: InfoPageViewProps) {
  const doc = INFO_PAGES[pageId];

  // Cookie preference toggles
  const [cookiePrefs, setCookiePrefs] = useState<CookiePrefs>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_COOKIES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          essential: true,
          functional: Boolean(parsed.functional),
          analytics: Boolean(parsed.analytics),
        };
      }
    } catch {
      // Ignore
    }
    return {essential: true, functional: true, analytics: false};
  });
  const [cookiesSaved, setCookiesSaved] = useState(false);

  // Contact form state
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactTopic, setContactTopic] = useState('Поддержка пользователей');
  const [contactMessage, setContactMessage] = useState('');
  const [contactError, setContactError] = useState('');
  const [contactSending, setContactSending] = useState(false);
  const [contactSent, setContactSent] = useState(false);

  const saveCookies = (next: CookiePrefs) => {
    setCookiePrefs(next);
    try {
      localStorage.setItem(STORAGE_COOKIES_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
    setCookiesSaved(true);
    window.setTimeout(() => setCookiesSaved(false), 2600);
  };

  const handleContactSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanedEmail = contactEmail.trim().toLowerCase();
    const cleanedMessage = contactMessage.trim();
    if (!cleanedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanedEmail)) {
      setContactError('Укажите корректный адрес электронной почты');
      return;
    }
    if (cleanedMessage.length < 10) {
      setContactError('Напишите сообщение хотя бы из нескольких слов');
      return;
    }

    setContactError('');
    setContactSending(true);
    try {
      const res = await fetch('/api/contact/send', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          name: contactName.trim(),
          email: cleanedEmail,
          topic: contactTopic,
          message: cleanedMessage,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setContactError('Отправка сообщений работает после публикации сайта на Vercel.');
        return;
      }

      const payload = (await res.json()) as {ok?: boolean; error?: string};
      if (!res.ok || !payload.ok) {
        setContactError(
          payload.error || 'Не удалось отправить сообщение. Попробуйте позже.'
        );
        return;
      }

      setContactSent(true);
      setContactName('');
      setContactEmail('');
      setContactMessage('');
    } catch {
      setContactError('Нет связи с сервером. Попробуйте ещё раз позже.');
    } finally {
      setContactSending(false);
    }
  };

  return (
    <div className="mx-auto max-w-[820px] px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <button
        type="button"
        onClick={onBackToCatalog}
        className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-[#9A9A9A] transition-colors hover:text-[#FFE01B] focus:outline-none focus-visible:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        Вернуться в каталог
      </button>

      <article className="mt-8">
        <header className="border-b border-white/[0.08] pb-8">
          <h1
            className="font-display text-[clamp(2rem,4vw,3.1rem)] font-extrabold leading-[1.1] tracking-tight text-[#F5F5F5]"
            style={{textWrap: 'balance'}}
          >
            {doc.title}
          </h1>
          <p className="mt-4 text-[16.5px] leading-[1.65] text-[#B0B0B0]">
            {doc.subtitle}
          </p>
          <p className="mt-5 text-[13px] text-[#808080]">
            Дата последнего обновления: {doc.updatedAt}
          </p>
        </header>

        <div className="mt-10 flex flex-col gap-10">
          {doc.sections.map((section) => (
            <section
              key={section.id}
              id={`section-${section.id}`}
              className="scroll-mt-28"
            >
              <h2 className="font-display text-[21px] font-bold tracking-tight text-[#F5F5F5] sm:text-[24px]">
                {section.title}
              </h2>
              <div className="mt-3.5 flex flex-col gap-4 text-[16px] leading-[1.72] text-[#C7C7C7]">
                {section.paragraphs.map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
                {section.bullets && (
                  <ul className="mt-1 list-disc flex flex-col gap-2.5 pl-5 marker:text-[#FFE01B]">
                    {section.bullets.map((b, idx) => (
                      <li key={idx} className="pl-1">
                        {b}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          ))}

          {/* Interactive Cookie Preferences Panel */}
          {pageId === 'cookies' && (
            <section className="rounded-[24px] border border-white/[0.08] bg-[#1A1A1A] p-6 sm:p-8">
              <h2 className="font-display text-xl font-bold text-[#F5F5F5]">
                Управление настройками cookie
              </h2>
              <p className="mt-1.5 text-sm text-[#9A9A9A]">
                Изменения применяются сразу в этом браузере.
              </p>

              <div className="mt-6 flex flex-col divide-y divide-white/[0.07]">
                <div className="flex items-start justify-between gap-6 py-4 first:pt-0">
                  <div>
                    <p className="font-display text-[15.5px] font-semibold text-[#F5F5F5]">
                      Обязательные параметры
                    </p>
                    <p className="mt-1 text-sm text-[#9A9A9A]">
                      Необходимы для работы сайта, сохранения состояния меню и
                      настроек безопасности. Всегда активны.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled
                    role="switch"
                    aria-checked="true"
                    className="relative mt-0.5 h-7 w-12 shrink-0 rounded-full bg-[#FFE01B]/60 opacity-80"
                  >
                    <span className="block h-5 w-5 translate-x-6 rounded-full bg-[#0F0F0F]" />
                  </button>
                </div>

                <div className="flex items-start justify-between gap-6 py-4">
                  <div>
                    <p className="font-display text-[15.5px] font-semibold text-[#F5F5F5]">
                      Функциональные
                    </p>
                    <p className="mt-1 text-sm text-[#9A9A9A]">
                      Запоминают ваш список «Избранное», имя профиля и последние
                      настройки качества в плеере.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={cookiePrefs.functional}
                    onClick={() =>
                      saveCookies({
                        ...cookiePrefs,
                        functional: !cookiePrefs.functional,
                      })
                    }
                    className={`relative mt-0.5 h-7 w-12 shrink-0 cursor-pointer rounded-full transition-colors ${
                      cookiePrefs.functional ? 'bg-[#FFE01B]' : 'bg-[#333333]'
                    }`}
                  >
                    <span
                      className={`block h-5 w-5 rounded-full transition-transform ${
                        cookiePrefs.functional
                          ? 'translate-x-6 bg-[#0F0F0F]'
                          : 'translate-x-1 bg-[#B3B3B3]'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-start justify-between gap-6 py-4 last:pb-0">
                  <div>
                    <p className="font-display text-[15.5px] font-semibold text-[#F5F5F5]">
                      Аналитические
                    </p>
                    <p className="mt-1 text-sm text-[#9A9A9A]">
                      Помогают оценивать стабильность работы и удобство
                      навигации в обезличенном виде.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={cookiePrefs.analytics}
                    onClick={() =>
                      saveCookies({
                        ...cookiePrefs,
                        analytics: !cookiePrefs.analytics,
                      })
                    }
                    className={`relative mt-0.5 h-7 w-12 shrink-0 cursor-pointer rounded-full transition-colors ${
                      cookiePrefs.analytics ? 'bg-[#FFE01B]' : 'bg-[#333333]'
                    }`}
                  >
                    <span
                      className={`block h-5 w-5 rounded-full transition-transform ${
                        cookiePrefs.analytics
                          ? 'translate-x-6 bg-[#0F0F0F]'
                          : 'translate-x-1 bg-[#B3B3B3]'
                      }`}
                    />
                  </button>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    saveCookies({
                      essential: true,
                      functional: true,
                      analytics: true,
                    })
                  }
                  className="cursor-pointer rounded-xl bg-[#FFE01B] px-5 py-2.5 font-display text-sm font-bold text-[#0F0F0F] hover:bg-[#FFEB47]"
                >
                  Принять все
                </button>
                <button
                  type="button"
                  onClick={() =>
                    saveCookies({
                      essential: true,
                      functional: false,
                      analytics: false,
                    })
                  }
                  className="cursor-pointer rounded-xl bg-[#292929] px-5 py-2.5 font-display text-sm font-semibold text-[#F5F5F5] hover:bg-[#353535]"
                >
                  Только обязательные
                </button>
                {cookiesSaved && (
                  <span className="inline-flex items-center gap-1.5 text-sm text-[#FFE01B]">
                    <Check className="h-4 w-4" />
                    Сохранено
                  </span>
                )}
              </div>
            </section>
          )}

          {/* Interactive Contact Form */}
          {pageId === 'contacts' && (
            <section className="rounded-[24px] border border-white/[0.08] bg-[#1A1A1A] p-6 sm:p-8">
              <h2 className="font-display text-xl font-bold text-[#F5F5F5]">
                Форма обратной связи
              </h2>
              <p className="mt-1.5 text-sm text-[#9A9A9A]">
                Оставьте сообщение — мы ответим на указанную почту.
              </p>

              {contactSent ? (
                <div className="mt-6 flex flex-col items-start gap-3 rounded-2xl bg-[#242424] p-5">
                  <p className="inline-flex items-center gap-2 font-display text-base font-bold text-[#FFE01B]">
                    <Check className="h-5 w-5" />
                    Сообщение отправлено
                  </p>
                  <p className="text-sm text-[#C2C2C2]">
                    Спасибо за обращение! Мы получили ваше письмо и ответим на
                    указанную почту.
                  </p>
                  <button
                    type="button"
                    onClick={() => setContactSent(false)}
                    className="mt-1 cursor-pointer text-sm text-[#9A9A9A] underline hover:text-white"
                  >
                    Написать ещё одно
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={handleContactSubmit}
                  className="mt-6 flex flex-col gap-4"
                  noValidate
                >
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className="flex flex-col gap-1.5 text-sm">
                      <span className="text-[#C2C2C2]">Имя</span>
                      <input
                        type="text"
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        placeholder="Как к вам обращаться"
                        className="h-11 rounded-xl border border-white/[0.08] bg-[#242424] px-4 text-[15px] text-[#F5F5F5] placeholder:text-[#737373] focus:border-[#FFE01B] focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1.5 text-sm">
                      <span className="text-[#C2C2C2]">Электронная почта</span>
                      <input
                        type="email"
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                        placeholder="you@example.com"
                        required
                        className="h-11 rounded-xl border border-white/[0.08] bg-[#242424] px-4 text-[15px] text-[#F5F5F5] placeholder:text-[#737373] focus:border-[#FFE01B] focus:outline-none"
                      />
                    </label>
                  </div>

                  <label className="flex flex-col gap-1.5 text-sm">
                    <span className="text-[#C2C2C2]">Тема обращения</span>
                    <select
                      value={contactTopic}
                      onChange={(e) => setContactTopic(e.target.value)}
                      className="h-11 rounded-xl border border-white/[0.08] bg-[#242424] px-4 text-[15px] text-[#F5F5F5] focus:border-[#FFE01B] focus:outline-none"
                    >
                      <option value="Поддержка пользователей">
                        Поддержка пользователей
                      </option>
                      <option value="Правовые вопросы">Правовые вопросы</option>
                      <option value="Реклама и сотрудничество">
                        Реклама и сотрудничество
                      </option>
                      <option value="Правообладателям">Правообладателям</option>
                      <option value="Предложения и партнёрство">
                        Предложения и партнёрство
                      </option>
                    </select>
                  </label>

                  <label className="flex flex-col gap-1.5 text-sm">
                    <span className="text-[#C2C2C2]">Сообщение</span>
                    <textarea
                      rows={4}
                      value={contactMessage}
                      onChange={(e) => setContactMessage(e.target.value)}
                      placeholder="Опишите ваш вопрос или предложение..."
                      required
                      className="resize-y rounded-xl border border-white/[0.08] bg-[#242424] px-4 py-3 text-[15px] text-[#F5F5F5] placeholder:text-[#737373] focus:border-[#FFE01B] focus:outline-none"
                    />
                  </label>

                  {contactError && (
                    <p className="text-sm text-[#FF8A65]" role="alert">
                      {contactError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={contactSending}
                    className="mt-1 w-fit cursor-pointer rounded-xl bg-[#FFE01B] px-6 py-3 font-display text-[15px] font-bold text-[#0F0F0F] transition-colors hover:bg-[#FFEB47] disabled:cursor-default disabled:opacity-70"
                  >
                    {contactSending ? 'Отправляем...' : 'Отправить сообщение'}
                  </button>
                </form>
              )}
            </section>
          )}
        </div>
      </article>
    </div>
  );
}
