import {useState} from 'react';
import {Check, Plus, Trash2, User, X} from 'lucide-react';
import {
  PROFILE_AVATAR_COLORS,
  type UserSubProfile,
} from '../lib/supabaseClient';
import type {CatalogTitle} from '../lib/kinoApi';

export type ActiveProfileKey = 'default' | 'kids' | `sub:${string}`;

const BLOCKED_KIDS_RATINGS = new Set([
  '16+',
  '17+',
  '18+',
  '21+',
  'R',
  'NC-17',
  'TV-MA',
]);

const BLOCKED_KIDS_GENRES = [
  'ужасы',
  'horror',
  'эротика',
  'триллер',
  'thriller',
  'криминал',
  'crime',
];

export function isKidsSafeTitle(item: CatalogTitle): boolean {
  const age = (item.ageRating ?? '').trim().toUpperCase();
  if (age && BLOCKED_KIDS_RATINGS.has(age)) return false;
  const numeric = Number.parseInt(age.replace('+', ''), 10);
  if (Number.isFinite(numeric) && numeric > 12) return false;
  const genres = item.genres.map((g) => g.toLowerCase());
  if (genres.some((g) => BLOCKED_KIDS_GENRES.some((b) => g.includes(b)))) {
    return false;
  }
  return true;
}

const COLOR_BG_CLASS: Record<string, string> = {
  '#FFE01B': 'bg-[#FFE01B] text-[#0F0F0F]',
  '#19A7D6': 'bg-[#19A7D6] text-[#0E171C]',
  '#4BC47C': 'bg-[#4BC47C] text-[#0C1A12]',
  '#F06A2E': 'bg-[#F06A2E] text-[#1D110A]',
  '#D457C7': 'bg-[#D457C7] text-[#1A0D19]',
  '#8B7AE8': 'bg-[#8B7AE8] text-[#131024]',
};

const COLOR_LABEL: Record<string, string> = {
  '#FFE01B': 'Жёлтый',
  '#19A7D6': 'Голубой',
  '#4BC47C': 'Зелёный',
  '#F06A2E': 'Оранжевый',
  '#D457C7': 'Розовый',
  '#8B7AE8': 'Фиолетовый',
};

export function getProfileAvatarClass(hex?: string | null): string {
  if (hex && COLOR_BG_CLASS[hex.toUpperCase()]) {
    return COLOR_BG_CLASS[hex.toUpperCase()];
  }
  if (hex) {
    const found = Object.entries(COLOR_BG_CLASS).find(
      ([k]) => k.toLowerCase() === hex.toLowerCase()
    );
    if (found) return found[1];
  }
  return COLOR_BG_CLASS['#FFE01B'];
}

function KidsStripeBadge({small = false}: {small?: boolean}) {
  return (
    <span
      className={`relative flex shrink-0 items-center justify-center overflow-hidden ${
        small ? 'h-6 w-6 rounded-full' : 'h-9 w-9 rounded-xl'
      }`}
      aria-hidden="true"
    >
      <span className="absolute inset-0 grid grid-cols-6">
        <span className="bg-[#1AA84A]" />
        <span className="bg-[#9AC92B]" />
        <span className="bg-[#FFE01B]" />
        <span className="bg-[#F37D2B]" />
        <span className="bg-[#EB3F9E]" />
        <span className="bg-[#A04CE5]" />
      </span>
      <span
        className={`relative rounded bg-[#C91F78] font-extrabold tracking-tight text-white ${
          small ? 'px-0.5 text-[6px] leading-none' : 'px-1 py-0.5 text-[9px] leading-none'
        }`}
      >
        kids
      </span>
    </span>
  );
}

interface ProfileDrawerSectionProps {
  user: {id: string; name: string; email: string} | null;
  subProfiles: UserSubProfile[];
  activeProfileKey: ActiveProfileKey;
  onSelectProfile: (key: ActiveProfileKey) => void;
  onCreateProfile: (input: {
    name: string;
    avatarColor: string;
    isKids: boolean;
  }) => Promise<string | null>;
  onDeleteProfile: (profileId: string) => Promise<string | null>;
  onOpenAuth: () => void;
}

export function ProfileDrawerSection({
  user,
  subProfiles,
  activeProfileKey,
  onSelectProfile,
  onCreateProfile,
  onDeleteProfile,
  onOpenAuth,
}: ProfileDrawerSectionProps) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [avatarColor, setAvatarColor] = useState<string>(PROFILE_AVATAR_COLORS[1]);
  const [isKids, setIsKids] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const canCreateMore = Boolean(user) && subProfiles.length < 6;

  const resetForm = () => {
    setCreating(false);
    setName('');
    setIsKids(false);
    setAvatarColor(PROFILE_AVATAR_COLORS[1]);
    setError(null);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) {
      setError('Введите имя профиля');
      return;
    }
    setSubmitting(true);
    setError(null);
    const err = await onCreateProfile({name: clean, avatarColor, isKids});
    setSubmitting(false);
    if (err) {
      setError(err);
      return;
    }
    resetForm();
  };

  const handleDelete = async (id: string) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    setDeletingId(id);
    setError(null);
    const err = await onDeleteProfile(id);
    setDeletingId(null);
    setConfirmDeleteId(null);
    if (err) setError(err);
  };

  return (
    <section
      className="mt-5 rounded-2xl border border-white/[0.06] bg-[#1E1E1E] p-3.5"
      aria-label="Выбор профиля"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-[#9A9A9A]">
          Кто смотрит?
        </span>
        {user && (
          <span className="text-[11px] text-[#7F7F7F] tabular-nums">
            {subProfiles.length}/6
          </span>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        {/* Built-in primary profile or guest */}
        <button
          type="button"
          onClick={() => onSelectProfile('default')}
          className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors ${
            activeProfileKey === 'default'
              ? 'bg-[#2C2C2C] ring-1 ring-[#FFE01B]/70'
              : 'hover:bg-[#262626]'
          }`}
        >
          {user ? (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFE01B] font-display text-sm font-bold text-[#0F0F0F]">
              {user.name.slice(0, 1).toUpperCase()}
            </span>
          ) : (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2A2E3D] text-[#E6E6E6]">
              <User className="h-4 w-4" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-[#F5F5F5]">
              {user ? user.name : 'Гость'}
            </p>
            <p className="truncate text-[11px] text-[#9A9A9A]">
              {user ? user.email : 'Основной каталог'}
            </p>
          </div>
          {activeProfileKey === 'default' && (
            <Check className="h-4 w-4 shrink-0 text-[#FFE01B]" />
          )}
        </button>

        {/* Custom saved profiles from Supabase */}
        {user &&
          subProfiles.map((profile) => {
            const key: ActiveProfileKey = `sub:${profile.id}`;
            const isActive = activeProfileKey === key;
            const isConfirming = confirmDeleteId === profile.id;

            return (
              <div
                key={profile.id}
                className={`flex items-center gap-2 rounded-xl pr-1.5 transition-colors ${
                  isActive
                    ? 'bg-[#2C2C2C] ring-1 ring-[#FFE01B]/70'
                    : 'hover:bg-[#262626]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDeleteId(null);
                    onSelectProfile(key);
                  }}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 px-2.5 py-2 text-left"
                >
                  {profile.isKids ? (
                    <KidsStripeBadge />
                  ) : (
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-display text-sm font-bold ${getProfileAvatarClass(
                        profile.avatarColor
                      )}`}
                    >
                      {profile.name.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[#F5F5F5]">
                      {profile.name}
                    </p>
                    <p className="truncate text-[11px] text-[#9A9A9A]">
                      {profile.isKids ? 'Детский · 0–12+' : 'Личный профиль'}
                    </p>
                  </div>
                  {isActive && (
                    <Check className="h-4 w-4 shrink-0 text-[#FFE01B]" />
                  )}
                </button>
                <button
                  type="button"
                  disabled={deletingId === profile.id}
                  onClick={() => void handleDelete(profile.id)}
                  className={`flex h-8 shrink-0 cursor-pointer items-center justify-center rounded-lg px-2 text-xs transition-colors disabled:opacity-50 ${
                    isConfirming
                      ? 'bg-[#E5484D]/20 text-[#FF8A8E] hover:bg-[#E5484D]/30'
                      : 'text-[#7F7F7F] hover:bg-white/[0.06] hover:text-[#E6E6E6]'
                  }`}
                  aria-label={
                    isConfirming
                      ? `Подтвердить удаление профиля ${profile.name}`
                      : `Удалить профиль ${profile.name}`
                  }
                  title={isConfirming ? 'Нажмите ещё раз для удаления' : 'Удалить профиль'}
                >
                  {isConfirming ? 'Удалить?' : <Trash2 className="h-3.5 w-3.5" />}
                </button>
              </div>
            );
          })}

        {/* Built-in Kids 0–12+ quick mode */}
        <button
          type="button"
          onClick={() => onSelectProfile('kids')}
          className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors ${
            activeProfileKey === 'kids'
              ? 'bg-[#2C2C2C] ring-1 ring-[#FFE01B]/70'
              : 'hover:bg-[#262626]'
          }`}
        >
          <KidsStripeBadge />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-[#F5F5F5]">
              Кино Плюс Kids
            </p>
            <p className="truncate text-[11px] text-[#9A9A9A]">0–12+</p>
          </div>
          {activeProfileKey === 'kids' && (
            <Check className="h-4 w-4 shrink-0 text-[#FFE01B]" />
          )}
        </button>
      </div>

      {/* Inline create-profile trigger or form */}
      {user ? (
        creating ? (
          <form
            onSubmit={(e) => void handleCreate(e)}
            className="mt-3 space-y-3 rounded-xl border border-white/[0.08] bg-[#161616] p-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#F5F5F5]">
                Новый профиль
              </span>
              <button
                type="button"
                onClick={resetForm}
                className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-[#9A9A9A] hover:bg-white/[0.08] hover:text-white"
                aria-label="Отменить создание"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={24}
              placeholder="Имя профиля"
              autoFocus
              className="h-9 w-full rounded-lg border border-white/[0.1] bg-[#222222] px-3 text-sm text-[#F5F5F5] placeholder:text-[#7F7F7F] focus:border-[#FFE01B]/70 focus:outline-none"
            />

            <div className="flex items-center gap-2">
              {PROFILE_AVATAR_COLORS.map((hex) => {
                const selected = avatarColor.toLowerCase() === hex.toLowerCase();
                return (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setAvatarColor(hex)}
                    className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-transform ${
                      COLOR_BG_CLASS[hex]
                    } ${selected ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#161616]' : 'opacity-80 hover:opacity-100'}`}
                    aria-label={COLOR_LABEL[hex] ?? hex}
                    aria-pressed={selected}
                  >
                    {selected && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                  </button>
                );
              })}
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[#D6D6D6]">
              <input
                type="checkbox"
                checked={isKids}
                onChange={(e) => setIsKids(e.target.checked)}
                className="h-4 w-4 accent-[#FFE01B]"
              />
              <span>Детский профиль (0–12+)</span>
            </label>

            {error && (
              <p className="text-xs text-[#FF8A8E]" role="alert">
                {error}
              </p>
            )}

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 cursor-pointer rounded-lg bg-[#FFE01B] px-3 py-2 text-xs font-bold text-[#0F0F0F] transition-colors hover:bg-[#FFEB47] disabled:opacity-60"
              >
                {submitting ? 'Сохранение…' : 'Сохранить'}
              </button>
              <button
                type="button"
                onClick={resetForm}
                className="cursor-pointer rounded-lg bg-[#262626] px-3 py-2 text-xs font-medium text-[#D6D6D6] hover:bg-[#323232]"
              >
                Отмена
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-2.5">
            {error && (
              <p className="mb-2 text-xs text-[#FF8A8E]" role="alert">
                {error}
              </p>
            )}
            {canCreateMore && (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setConfirmDeleteId(null);
                  setCreating(true);
                }}
                className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/[0.15] px-3 py-2 text-xs font-semibold text-[#D6D6D6] transition-colors hover:border-[#FFE01B]/60 hover:bg-[#262626] hover:text-[#FFE01B]"
              >
                <Plus className="h-3.5 w-3.5" />
                Создать профиль
              </button>
            )}
          </div>
        )
      ) : (
        <button
          type="button"
          onClick={onOpenAuth}
          className="mt-2.5 w-full cursor-pointer rounded-xl bg-[#262626] px-3 py-2 text-center text-[11px] font-medium text-[#B8B8B8] transition-colors hover:bg-[#303030] hover:text-[#F5F5F5]"
        >
          Войдите, чтобы создавать и сохранять профили
        </button>
      )}
    </section>
  );
}
