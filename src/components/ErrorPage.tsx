import {ArrowLeft, RefreshCw, WifiOff} from 'lucide-react';

export type ErrorPageCode = '401' | '403' | '404' | '500' | '503' | 'offline';

interface ErrorCopy {
  displayCode: string;
  title: string;
  description: string;
  preferRetry: boolean;
}

const ERROR_COPY: Record<ErrorPageCode, ErrorCopy> = {
  '401': {
    displayCode: '401',
    title: 'Требуется вход',
    description: 'Войдите в аккаунт, чтобы открыть эту страницу.',
    preferRetry: false,
  },
  '403': {
    displayCode: '403',
    title: 'Доступ ограничен',
    description: 'Эта страница недоступна для текущего аккаунта.',
    preferRetry: false,
  },
  '404': {
    displayCode: '404',
    title: 'Страница не найдена',
    description:
      'Возможно, ссылка устарела, фильм был удалён или в адресе есть опечатка.',
    preferRetry: false,
  },
  '500': {
    displayCode: '500',
    title: 'Что-то пошло не так',
    description:
      'Произошла внутренняя ошибка. Попробуйте обновить страницу или вернуться позже.',
    preferRetry: true,
  },
  '503': {
    displayCode: '503',
    title: 'Сервис временно недоступен',
    description:
      'Мы уже работаем над восстановлением. Загляните чуть позже или попробуйте снова.',
    preferRetry: true,
  },
  offline: {
    displayCode: '',
    title: 'Нет соединения',
    description: 'Проверьте подключение к интернету и попробуйте снова.',
    preferRetry: true,
  },
};

export interface ErrorPageProps {
  code: ErrorPageCode;
  title?: string;
  description?: string;
  onBack?: () => void;
  backLabel?: string;
  onRetry?: () => void;
  retryLabel?: string;
  onPrimaryAction?: () => void;
  primaryLabel?: string;
  onContact?: () => void;
  compact?: boolean;
}

export function ErrorPage({
  code,
  title,
  description,
  onBack,
  backLabel = 'Вернуться в каталог',
  onRetry,
  retryLabel = 'Попробовать снова',
  onPrimaryAction,
  primaryLabel,
  onContact,
  compact = false,
}: ErrorPageProps) {
  const preset = ERROR_COPY[code];
  const resolvedTitle = title ?? preset.title;
  const resolvedDescription = description ?? preset.description;

  const wrapperClass = compact
    ? 'flex flex-col items-center justify-center rounded-[24px] border border-white/[0.08] bg-[#1A1A1A] px-6 py-16 text-center sm:px-10'
    : 'mx-auto flex min-h-[68vh] max-w-[680px] flex-col items-center justify-center px-5 py-20 text-center sm:px-8 sm:py-28';

  const codeClass = compact
    ? 'font-display text-[clamp(3.75rem,9vw,5.25rem)] font-extrabold leading-none tracking-[-0.04em] text-[#FFE01B] tabular-nums select-none'
    : 'font-display text-[clamp(5.25rem,16vw,9.5rem)] font-extrabold leading-none tracking-[-0.04em] text-[#FFE01B] tabular-nums select-none';

  const primaryButtonClass =
    'inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-[#FFE01B] px-6 py-3 font-display text-sm font-bold text-[#0F0F0F] transition-colors duration-150 hover:bg-[#FFEB47] focus:outline-none focus-visible:ring-2 focus-visible:ring-white';

  const secondaryButtonClass =
    'inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-2xl border border-white/[0.08] bg-[#1F1F1F] px-6 py-3 font-display text-sm font-semibold text-[#F5F5F5] transition-colors duration-150 hover:bg-[#2A2A2A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE01B]';

  return (
    <section
      className={wrapperClass}
      role="alert"
      aria-live="polite"
      aria-labelledby={`error-title-${code}`}
    >
      {code === 'offline' ? (
        <WifiOff
          className={
            compact
              ? 'h-12 w-12 text-[#FFE01B]'
              : 'h-16 w-16 text-[#FFE01B] sm:h-20 sm:w-20'
          }
          strokeWidth={1.6}
          aria-hidden="true"
        />
      ) : (
        <p className={codeClass} aria-hidden="true">
          {preset.displayCode}
        </p>
      )}

      <h1
        id={`error-title-${code}`}
        className={
          compact
            ? 'mt-5 font-display text-2xl font-extrabold tracking-tight text-[#F5F5F5] sm:text-[26px]'
            : 'mt-6 font-display text-[clamp(1.65rem,3.5vw,2.45rem)] font-extrabold tracking-tight text-[#F5F5F5]'
        }
      >
        {resolvedTitle}
      </h1>

      <p
        className={
          compact
            ? 'mt-2.5 max-w-md text-[15px] leading-relaxed text-[#9A9A9A]'
            : 'mt-3 max-w-md text-[15.5px] leading-relaxed text-[#9A9A9A] sm:text-base'
        }
      >
        {resolvedDescription}
      </p>

      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        {onPrimaryAction && primaryLabel ? (
          <>
            <button
              type="button"
              onClick={onPrimaryAction}
              className={primaryButtonClass}
            >
              {primaryLabel}
            </button>
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className={secondaryButtonClass}
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                {backLabel}
              </button>
            )}
          </>
        ) : preset.preferRetry && onRetry ? (
          <>
            <button
              type="button"
              onClick={onRetry}
              className={primaryButtonClass}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              {retryLabel}
            </button>
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className={secondaryButtonClass}
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                {backLabel}
              </button>
            )}
          </>
        ) : (
          <>
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className={primaryButtonClass}
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                {backLabel}
              </button>
            )}
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className={secondaryButtonClass}
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                {retryLabel}
              </button>
            )}
          </>
        )}

        {onContact && (
          <button
            type="button"
            onClick={onContact}
            className="cursor-pointer px-4 py-3 text-sm font-medium text-[#9A9A9A] transition-colors hover:text-[#FFE01B] focus:outline-none focus-visible:underline"
          >
            Написать нам
          </button>
        )}
      </div>
    </section>
  );
}
