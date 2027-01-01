import {useEffect, useState, type FormEvent} from 'react';
import {ArrowLeft, Loader2, Mail, X} from 'lucide-react';
import {isSupabaseConfigured, supabase} from '../lib/supabaseClient';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AuthModal({isOpen, onClose}: AuthModalProps) {
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  useEffect(() => {
    if (!isOpen) {
      setError('');
      setNotice('');
      setCode('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const sendOtpCode = async (targetEmail: string) => {
    if (!supabase) {
      setError(
        'Вход по коду станет доступен сразу после добавления VITE_SUPABASE_URL и VITE_SUPABASE_PUBLISHABLE_KEY в переменные Vercel.'
      );
      return;
    }

    setLoading(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/auth/send-code', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          email: targetEmail,
          name: name.trim() || undefined,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setError('Отправка кода через Resend работает после публикации сайта на Vercel.');
        return;
      }

      const payload = (await res.json()) as {ok?: boolean; error?: string};
      if (!res.ok || !payload.ok) {
        setError(
          payload.error || 'Не удалось отправить код. Попробуйте ещё раз позже.'
        );
        return;
      }

      setStep('code');
      setCooldown(60);
      setNotice(`Мы отправили код подтверждения на ${targetEmail}`);
    } catch {
      setError('Нет связи с сервером. Попробуйте ещё раз позже.');
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = email.trim().toLowerCase();
    if (!cleaned || !cleaned.includes('@') || !cleaned.includes('.')) {
      setError('Укажите корректный адрес электронной почты');
      return;
    }
    await sendOtpCode(cleaned);
  };

  const handleVerifyCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    const token = code.replace(/\D+/g, '').trim();
    if (token.length < 6) {
      setError('Введите 6-значный код из письма');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const {error: verifyErr} = await supabase.auth.verifyOtp({
        email: email.trim().toLowerCase(),
        token,
        type: 'email',
      });
      if (verifyErr) {
        setError('Неверный или устаревший код. Проверьте письмо и попробуйте ещё раз.');
        return;
      }
      setStep('email');
      setCode('');
      setNotice('');
      onClose();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={onClose}
    >
      <div
        className="relative max-h-[92vh] w-full overflow-y-auto rounded-t-[28px] rounded-b-none border-x-0 border-b-0 border-t border-white/[0.1] bg-[#1A1A1A] px-6 pb-[calc(1.75rem+env(safe-area-inset-bottom))] pt-3 shadow-2xl sm:max-w-md sm:rounded-[28px] sm:border sm:border-white/[0.08] sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/15 sm:hidden"
        />

        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-5 flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl bg-[#292929] text-[#E6E6E6] transition-colors hover:bg-[#363636] sm:top-4"
          aria-label="Закрыть окно входа"
        >
          <X className="h-4 w-4" />
        </button>

        {step === 'code' ? (
          <>
            <button
              type="button"
              onClick={() => {
                setStep('email');
                setCode('');
                setError('');
              }}
              className="mb-4 inline-flex cursor-pointer items-center gap-1.5 text-sm text-[#9A9A9A] hover:text-[#FFE01B]"
            >
              <ArrowLeft className="h-4 w-4" />
              Изменить почту
            </button>

            <h2
              id="auth-modal-title"
              className="font-display text-2xl font-bold tracking-tight text-[#F5F5F5]"
            >
              Введите код из письма
            </h2>
            <p className="mt-2 text-sm text-[#9A9A9A]">
              {notice || `Код отправлен на ${email}.`}
            </p>

            <form onSubmit={handleVerifyCode} className="mt-6 flex flex-col gap-4">
              <label className="flex flex-col gap-1.5 text-sm">
                <span className="text-[#C2C2C2]">Код подтверждения</span>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={8}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D+/g, ''))}
                  placeholder="123456"
                  className="h-14 rounded-xl border border-white/[0.08] bg-[#242424] px-4 text-center font-display text-2xl font-bold tracking-[0.35em] text-[#F5F5F5] tabular-nums placeholder:tracking-[0.2em] placeholder:text-[#5C5C5C] focus:border-[#FFE01B] focus:outline-none"
                  required
                  autoFocus
                />
              </label>

              {error && (
                <p className="text-sm text-[#FF8A65]" role="alert">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="mt-1 flex h-[52px] cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#FFE01B] px-6 font-display text-[15px] font-bold text-[#0F0F0F] transition-colors hover:bg-[#FFEB47] disabled:opacity-60"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Подтвердить и войти
              </button>

              <button
                type="button"
                disabled={cooldown > 0 || loading}
                onClick={() => void sendOtpCode(email.trim().toLowerCase())}
                className="cursor-pointer text-center text-sm text-[#9A9A9A] transition-colors hover:text-[#F5F5F5] disabled:cursor-default disabled:opacity-50"
              >
                {cooldown > 0
                  ? `Отправить повторно через ${cooldown} с`
                  : 'Отправить код повторно'}
              </button>
            </form>
          </>
        ) : (
          <>
            <h2
              id="auth-modal-title"
              className="font-display text-2xl font-bold tracking-tight text-[#F5F5F5]"
            >
              Вход в Кино Плюс
            </h2>
            <p className="mt-2 text-sm text-[#9A9A9A]">
              Войдите по одноразовому коду на почту — без пароля. Избранное и
              история просмотров сохранятся в вашем профиле.
            </p>

            {!isSupabaseConfigured && (
              <div className="mt-4 rounded-xl border border-[#FFE01B]/30 bg-[#FFE01B]/10 p-3.5 text-xs leading-relaxed text-[#F5F5F5]">
                Чтобы включить вход по коду, добавьте{' '}
                <code className="text-[#FFE01B]">VITE_SUPABASE_URL</code> и{' '}
                <code className="text-[#FFE01B]">
                  VITE_SUPABASE_PUBLISHABLE_KEY
                </code>{' '}
                в переменные окружения.
              </div>
            )}

            <form onSubmit={handleEmailSubmit} className="mt-6 flex flex-col gap-4">
              <label className="flex flex-col gap-1.5 text-sm">
                <span className="text-[#C2C2C2]">Имя (необязательно)</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Например, Алексей"
                  className="rounded-xl border border-white/[0.08] bg-[#242424] px-4 py-3 text-[15px] text-[#F5F5F5] placeholder:text-[#737373] focus:border-[#FFE01B] focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1.5 text-sm">
                <span className="text-[#C2C2C2]">Электронная почта</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="rounded-xl border border-white/[0.08] bg-[#242424] px-4 py-3 text-[15px] text-[#F5F5F5] placeholder:text-[#737373] focus:border-[#FFE01B] focus:outline-none"
                  required
                />
              </label>

              {error && (
                <p className="text-sm text-[#FF8A65]" role="alert">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="mt-1 flex h-[52px] cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#FFE01B] px-6 font-display text-[15px] font-bold text-[#0F0F0F] transition-colors hover:bg-[#FFEB47] disabled:opacity-60"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Mail className="h-4 w-4" />
                )}
                Получить код на почту
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
