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

drop policy if exists "Users insert own profile" on public.profiles;
create policy "Users insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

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
