import {useEffect, useState} from 'react';
import {AlertCircle, ArrowLeft, CheckCircle2, Loader2} from 'lucide-react';

interface UnsubscribePageProps {
  token: string;
  onBack: () => void;
}

export function UnsubscribePage({token, onBack}: UnsubscribePageProps) {
  const [state, setState] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');

  useEffect(() => {
    const resolvedToken =
      token.trim() ||
      new URLSearchParams(window.location.search).get('token')?.trim() ||
      '';

    if (!resolvedToken) {
      setState('error');
      setMessage('В ссылке не найден код отписки. Проверьте адрес из письма.');
      return;
    }

    let active = true;
    const run = async () => {
      setState('loading');
      try {
        const res = await fetch('/api/newsletter/unsubscribe', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({token: resolvedToken}),
        });

        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
          if (!active) return;
          setState('error');
          setMessage('Отписка работает после публикации сайта на Vercel.');
          return;
        }

        const payload = (await res.json()) as {
          ok?: boolean;
          email?: string;
          error?: string;
        };

        if (!active) return;
        if (!res.ok || !payload.ok) {
          setState('error');
          setMessage(payload.error || 'Подписка не найдена или уже была отменена.');
          return;
        }

        setEmail(String(payload.email ?? ''));
        setState('success');
        setMessage('Вы успешно отписались от рассылки Кино Плюс.');
      } catch {
        if (!active) return;
        setState('error');
        setMessage('Не удалось выполнить запрос. Попробуйте открыть ссылку позже.');
      }
    };

    void run();
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="mx-auto max-w-[640px] px-5 pb-20 pt-10 sm:px-8 sm:pt-14">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-[#9A9A9A] transition-colors hover:text-[#FFE01B] focus:outline-none focus-visible:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        Назад к каталогу
      </button>

      <div className="mt-8 flex flex-col items-center rounded-[24px] border border-white/[0.08] bg-[#1A1A1A] px-6 py-14 text-center sm:px-10">
        {state === 'loading' ? (
          <>
            <Loader2 className="h-9 w-9 animate-spin text-[#FFE01B]" />
            <h1 className="mt-5 font-display text-2xl font-bold text-[#F5F5F5]">
              Отменяем подписку...
            </h1>
            <p className="mt-2 text-sm text-[#9A9A9A]">
              Подождите пару секунд.
            </p>
          </>
        ) : state === 'success' ? (
          <>
            <CheckCircle2 className="h-10 w-10 text-[#FFE01B]" />
            <h1 className="mt-5 font-display text-2xl font-bold text-[#F5F5F5]">
              Вы отписаны
            </h1>
            <p className="mt-2 max-w-md text-[15px] leading-relaxed text-[#C8C8C8]">
              {message}
              {email ? (
                <>
                  {' '}
                  Письма больше не будут приходить на <strong>{email}</strong>.
                </>
              ) : null}
            </p>
          </>
        ) : (
          <>
            <AlertCircle className="h-10 w-10 text-[#FFB4A2]" />
            <h1 className="mt-5 font-display text-2xl font-bold text-[#F5F5F5]">
              Не удалось отписаться
            </h1>
            <p className="mt-2 max-w-md text-[15px] leading-relaxed text-[#9A9A9A]">
              {message}
            </p>
          </>
        )}

        <button
          type="button"
          onClick={onBack}
          className="mt-8 cursor-pointer rounded-2xl bg-[#FFE01B] px-6 py-3 font-display text-sm font-bold text-[#0F0F0F] transition-colors hover:bg-[#FFEB47]"
        >
          Вернуться в каталог
        </button>
      </div>
    </div>
  );
}
