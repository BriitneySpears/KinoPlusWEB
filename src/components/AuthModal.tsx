import {useEffect, useState, type FormEvent} from 'react';
import {X} from 'lucide-react';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSignIn: (user: {name: string; email: string}) => void;
}

export function AuthModal({isOpen, onClose, onSignIn}: AuthModalProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Укажите корректную почту');
      return;
    }
    const displayName =
      name.trim() || trimmedEmail.split('@')[0].slice(0, 18);
    setError('');
    onSignIn({name: displayName, email: trimmedEmail});
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md rounded-[28px] border border-white/[0.08] bg-[#1A1A1A] p-7 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl bg-[#292929] text-[#E6E6E6] transition-colors hover:bg-[#363636]"
          aria-label="Закрыть окно входа"
        >
          <X className="h-4 w-4" />
        </button>

        <h2
          id="auth-modal-title"
          className="font-display text-2xl font-bold tracking-tight text-[#F5F5F5]"
        >
          Вход в Кино Плюс
        </h2>
        <p className="mt-2 text-sm text-[#9A9A9A]">
          Сохраняйте фильмы в избранное и возвращайтесь к просмотру на любом
          устройстве.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="text-[#C2C2C2]">Имя</span>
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
            className="mt-2 cursor-pointer rounded-2xl bg-[#FFE01B] px-6 py-3.5 font-display text-[15px] font-bold text-[#0F0F0F] transition-colors duration-150 hover:bg-[#FFEB47] focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            Войти
          </button>
        </form>
      </div>
    </div>
  );
}
