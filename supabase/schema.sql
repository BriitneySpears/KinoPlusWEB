-- Кино Плюс — схема базы данных Supabase
-- Скопируйте и выполните этот файл в Supabase -> SQL Editor

-- 1. Профили пользователей
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Users read own profile" on public.profiles;
create policy "Users read own profile"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Запрещаем пользователю менять любые служебные колонки профиля (id, email, created_at)
revoke all on public.profiles from anon;
revoke insert, update, delete on public.profiles from authenticated;
grant select on public.profiles to authenticated;
grant insert (id, email, display_name, updated_at) on public.profiles to authenticated;
grant update (display_name, updated_at) on public.profiles to authenticated;

-- Пользователь не может подставить чужую почту при первом INSERT
drop policy if exists "Users insert own profile" on public.profiles;
create policy "Users insert own profile"
  on public.profiles for insert
  with check (
    auth.uid() = id
    and (email is null or lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')))
  );

-- Автоматическое создание профиля при регистрации / первом входе по коду
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    new.email,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(coalesce(new.email, ''), '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. Избранное (синхронизируется между устройствами)
create table if not exists public.favorites (
  id bigserial primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  title_id text not null,
  source text not null default 'metadata' check (source in ('vibix', 'metadata')),
  payload jsonb not null,
  created_at timestamptz not null default now(),
  unique (user_id, title_id)
);

create index if not exists idx_favorites_user_created
  on public.favorites (user_id, created_at desc);

alter table public.favorites enable row level security;

drop policy if exists "Users manage own favorites" on public.favorites;
create policy "Users manage own favorites"
  on public.favorites for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 3. История просмотров
create table if not exists public.watch_history (
  id bigserial primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  title_id text not null,
  source text not null default 'metadata' check (source in ('vibix', 'metadata')),
  media_type text not null default 'movie' check (media_type in ('movie', 'tv')),
  title text not null,
  year integer,
  poster_url text,
  kp_id text,
  imdb_id text,
  season integer,
  episode integer,
  watched_at timestamptz not null default now(),
  unique (user_id, title_id)
);

create index if not exists idx_watch_history_user_time
  on public.watch_history (user_id, watched_at desc);

alter table public.watch_history enable row level security;

drop policy if exists "Users manage own watch history" on public.watch_history;
create policy "Users manage own watch history"
  on public.watch_history for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 4. Подписчики рассылки (публичное чтение ЗАПРЕЩЕНО для приватности)
create table if not exists public.newsletter_subscribers (
  id bigserial primary key,
  email text not null unique,
  status text not null default 'active' check (status in ('active', 'unsubscribed')),
  unsubscribe_token text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.newsletter_subscribers enable row level security;

-- Чтение/обновление/удаление выполняются только серверными функциями через SUPABASE_SECRET_KEY

-- 5. Кэш каталога фильмов и сериалов (быстрая загрузка главной и карточек)
create table if not exists public.catalog_cache (
  id text primary key,
  source text not null check (source in ('vibix', 'metadata')),
  media_type text not null check (media_type in ('movie', 'tv')),
  title text not null,
  year integer,
  rating text,
  poster_url text,
  backdrop_url text,
  kp_id text,
  imdb_id text,
  is_trending boolean not null default false,
  trending_category text not null default 'all' check (trending_category in ('all', 'movie', 'tv')),
  trending_rank integer,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

create index if not exists idx_catalog_cache_trending
  on public.catalog_cache (is_trending, trending_category, trending_rank asc nulls last, updated_at desc);

create index if not exists idx_catalog_cache_title
  on public.catalog_cache using gin (to_tsvector('russian', title));

alter table public.catalog_cache enable row level security;

-- Читать кэш могут все посетители, а писать — только серверная функция /api/catalog/sync через SUPABASE_SECRET_KEY
drop policy if exists "Public can read catalog cache" on public.catalog_cache;
create policy "Public can read catalog cache"
  on public.catalog_cache for select
  using (true);

revoke insert, update, delete on public.catalog_cache from anon, authenticated;

-- 6. Список администраторов (строго серверная таблица, недоступна из браузера)
create table if not exists public.app_admins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users (id) on delete cascade,
  email text not null unique check (email = lower(email)),
  is_active boolean not null default true,
  granted_at timestamptz not null default now()
);

alter table public.app_admins enable row level security;

-- Полный запрет на чтение/изменение/удаление из браузера для любых ролей
revoke all on public.app_admins from public, anon, authenticated;

-- Автоматически привязывает user_id к записи администратора при первом входе по подтверждённой почте
create or replace function public.link_admin_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is not null and new.email_confirmed_at is not null then
    update public.app_admins
    set user_id = new.id
    where lower(email) = lower(new.email)
      and user_id is null;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_link_admin on auth.users;
create trigger on_auth_user_link_admin
  after insert or update of email_confirmed_at on auth.users
  for each row execute procedure public.link_admin_user();

-- 7. Неизменяемый журнал действий администратора (только для сервера)
create table if not exists public.admin_audit_logs (
  id bigserial primary key,
  admin_user_id uuid references auth.users (id) on delete set null,
  admin_email text not null,
  action text not null,
  subject text,
  recipient_count integer not null default 0,
  test_only boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.admin_audit_logs enable row level security;
revoke all on public.admin_audit_logs from public, anon, authenticated;

-- Назначение администратора (безопасно запускать повторно)
insert into public.app_admins (user_id, email, is_active)
values (
  (select id from auth.users where lower(email) = lower('hoydrop@gmail.com') and email_confirmed_at is not null limit 1),
  lower('hoydrop@gmail.com'),
  true
)
on conflict (email) do update
set
  user_id = coalesce(public.app_admins.user_id, excluded.user_id),
  is_active = true;

-- Запрет прямого доступа к таблице подписчиков из браузера и явные права для сервера
revoke all on public.newsletter_subscribers from public, anon, authenticated;
grant all on public.newsletter_subscribers to service_role;
grant usage, select on sequence public.newsletter_subscribers_id_seq to service_role;
grant all on public.app_admins to service_role;
grant all on public.admin_audit_logs to service_role;
grant usage, select on sequence public.admin_audit_logs_id_seq to service_role;
grant all on public.catalog_cache to service_role;

-- 8. Пользовательские профили («Кто смотрит?» на ТВ и в боковом меню на сайте)
create table if not exists public.user_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 24),
  avatar_color text not null default '#FFE01B' check (avatar_color ~ '^#[0-9A-Fa-f]{6}$'),
  is_kids boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_user_profiles_user_order
  on public.user_profiles (user_id, sort_order asc, created_at asc);

alter table public.user_profiles enable row level security;

drop policy if exists "Users read own sub-profiles" on public.user_profiles;
create policy "Users read own sub-profiles"
  on public.user_profiles for select
  using (auth.uid() = user_id);

drop policy if exists "Users insert own sub-profiles" on public.user_profiles;
create policy "Users insert own sub-profiles"
  on public.user_profiles for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users update own sub-profiles" on public.user_profiles;
create policy "Users update own sub-profiles"
  on public.user_profiles for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users delete own sub-profiles" on public.user_profiles;
create policy "Users delete own sub-profiles"
  on public.user_profiles for delete
  using (auth.uid() = user_id);

revoke all on public.user_profiles from public, anon;
revoke insert, update, delete on public.user_profiles from authenticated;
grant select, delete on public.user_profiles to authenticated;
grant insert (user_id, name, avatar_color, is_kids, sort_order, updated_at) on public.user_profiles to authenticated;
grant update (name, avatar_color, is_kids, sort_order, updated_at) on public.user_profiles to authenticated;
grant all on public.user_profiles to service_role;

-- Ограничение: не более 6 профилей на один аккаунт
create or replace function public.enforce_max_user_profiles()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.user_profiles where user_id = new.user_id) >= 6 then
    raise exception 'Максимум 6 профилей на один аккаунт';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_max_user_profiles on public.user_profiles;
create trigger trg_enforce_max_user_profiles
  before insert on public.user_profiles
  for each row execute procedure public.enforce_max_user_profiles();
