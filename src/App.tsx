import {useEffect, useMemo, useRef, useState} from 'react';
import {
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Menu,
  Play,
  Search,
  User,
  X,
} from 'lucide-react';
import {BrandLogo} from './components/BrandLogo';
import {PosterVisual} from './components/PosterVisual';
import {MovieModal} from './components/MovieModal';
import {AuthModal} from './components/AuthModal';
import {SiteFooter} from './components/SiteFooter';
import {InfoPageView} from './components/InfoPageView';
import {INFO_PAGE_ORDER, type InfoPageId} from './data/legalPages';
import {
  GENRES,
  MOVIES,
  type GenreId,
  type MovieItem,
} from './data/catalog';

function parseHashToInfoPage(): InfoPageId | null {
  const hash = window.location.hash.replace(/^#\/?/, '').trim() as InfoPageId;
  return INFO_PAGE_ORDER.includes(hash) ? hash : null;
}

type MediaFilter = 'all' | 'film' | 'series' | 'saved';

interface UserProfile {
  name: string;
  email: string;
}

const STORAGE_SAVED_KEY = 'kinoplus_saved_ids';
const STORAGE_USER_KEY = 'kinoplus_user';

export default function App() {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeGenre, setActiveGenre] = useState<GenreId | null>(null);
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>('all');
  const [menuOpen, setMenuOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);

  const [selectedMovie, setSelectedMovie] = useState<MovieItem | null>(null);
  const [startInPlayer, setStartInPlayer] = useState(false);
  const [activeInfoPage, setActiveInfoPage] = useState<InfoPageId | null>(() =>
    parseHashToInfoPage()
  );

  const [savedIds, setSavedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_SAVED_KEY);
      return raw ? JSON.parse(raw) : ['severny-svet', 'posledniy-mayak'];
    } catch {
      return ['severny-svet', 'posledniy-mayak'];
    }
  });

  const [user, setUser] = useState<UserProfile | null>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  const catalogRef = useRef<HTMLElement>(null);
  const genresRef = useRef<HTMLElement>(null);
  const genreScrollRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SAVED_KEY, JSON.stringify(savedIds));
    } catch {
      // Ignore storage quota issues
    }
  }, [savedIds]);

  useEffect(() => {
    try {
      if (user) {
        localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(user));
      } else {
        localStorage.removeItem(STORAGE_USER_KEY);
      }
    } catch {
      // Ignore storage quota issues
    }
  }, [user]);

  useEffect(() => {
    const handleHashChange = () => {
      setActiveInfoPage(parseHashToInfoPage());
      window.scrollTo({top: 0, behavior: 'auto'});
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const openInfoPage = (id: InfoPageId) => {
    setMenuOpen(false);
    setActiveInfoPage(id);
    window.location.hash = `#/${id}`;
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const leaveInfoPage = (afterLeave?: () => void) => {
    if (window.location.hash) {
      window.history.pushState(null, '', window.location.pathname + window.location.search);
    }
    setActiveInfoPage(null);
    if (afterLeave) {
      window.setTimeout(afterLeave, 40);
    }
  };

  const toggleSave = (id: string) => {
    setSavedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const spotlightMovie =
    MOVIES.find((m) => m.id === 'posledniy-mayak') ?? MOVIES[3];

  const openMovie = (movie: MovieItem, playImmediately = false) => {
    setSelectedMovie(movie);
    setStartInPlayer(playImmediately);
  };

  const scrollToCatalog = () => {
    leaveInfoPage(() => {
      catalogRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'});
    });
  };

  const scrollToGenres = () => {
    leaveInfoPage(() => {
      genresRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'});
    });
  };

  const resetToHome = () => {
    setSearchQuery('');
    setActiveGenre(null);
    setMediaFilter('all');
    setMenuOpen(false);
    leaveInfoPage(() => {
      window.scrollTo({top: 0, behavior: 'smooth'});
    });
  };

  const scrollGenresRow = (direction: 'left' | 'right') => {
    genreScrollRef.current?.scrollBy({
      left: direction === 'left' ? -320 : 320,
      behavior: 'smooth',
    });
  };

  const filteredMovies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return MOVIES.filter((movie) => {
      if (mediaFilter === 'film' && movie.type !== 'film') return false;
      if (mediaFilter === 'series' && movie.type !== 'series') return false;
      if (mediaFilter === 'saved' && !savedIds.includes(movie.id)) return false;
      if (activeGenre && movie.genre !== activeGenre) return false;
      if (q) {
        const haystack = [
          movie.title,
          movie.genreLabel,
          movie.director,
          movie.country,
          String(movie.year),
          movie.cast.join(' '),
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      }
      return true;
    });
  }, [searchQuery, activeGenre, mediaFilter, savedIds]);

  const activeGenreName = activeGenre
    ? GENRES.find((g) => g.id === activeGenre)?.name
    : null;

  const catalogHeading = searchQuery.trim()
    ? `Поиск: «${searchQuery.trim()}»`
    : activeGenreName
      ? activeGenreName
      : mediaFilter === 'saved'
        ? 'Избранное'
        : mediaFilter === 'series'
          ? 'Сериалы'
          : mediaFilter === 'film'
            ? 'Фильмы'
            : 'Сейчас смотрят';

  const handleGenreClick = (id: GenreId) => {
    setActiveGenre((prev) => (prev === id ? null : id));
    setMediaFilter('all');
    window.setTimeout(scrollToCatalog, 40);
  };

  return (
    <div className="min-h-screen bg-[#0F0F0F] text-[#F5F5F5]">
      {/* Clean pure-neutral header */}
      <header className="sticky top-0 z-30 bg-[#0F0F0F]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1280px] items-center gap-4 px-5 py-4 sm:gap-7 sm:px-8">
          <BrandLogo onClick={resetToHome} />

          {/* Desktop search bar */}
          <div className="relative hidden flex-1 md:flex md:max-w-[560px]">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#9A9A9A]"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (e.target.value.trim().length > 0 && activeInfoPage) {
                  leaveInfoPage();
                }
                if (e.target.value.trim().length === 1) {
                  setMediaFilter('all');
                }
              }}
              placeholder="Поиск по фильму, жанру, режиссёру или году"
              className="h-11 w-full rounded-full border border-white/[0.07] bg-[#1F1F1F] pl-11 pr-10 text-[14.5px] text-[#F5F5F5] placeholder:text-[#858585] transition-colors focus:border-[#FFE01B]/70 focus:bg-[#262626] focus:outline-none"
              aria-label="Поиск по каталогу"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[#9A9A9A] transition-colors hover:bg-white/10 hover:text-white"
                aria-label="Очистить поиск"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-2.5">
            {user ? (
              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                className="flex h-11 cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-2xl bg-[#1F1F1F] px-4 font-display text-[14px] font-semibold text-[#F5F5F5] transition-colors hover:bg-[#2B2B2B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE01B]"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#FFE01B] text-xs font-bold text-[#0F0F0F]">
                  {user.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="hidden max-w-[120px] truncate sm:inline">
                  {user.name}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="h-11 cursor-pointer whitespace-nowrap rounded-2xl bg-[#FFE01B] px-6 font-display text-[14.5px] font-bold text-[#0F0F0F] transition-colors duration-150 hover:bg-[#FFEB47] focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                Войти
              </button>
            )}

            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-2xl border border-white/[0.07] bg-[#1D1D1D] text-[#F5F5F5] transition-colors hover:bg-[#292929] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE01B]"
              aria-label="Открыть меню"
            >
              <Menu className="h-[19px] w-[19px]" />
            </button>
          </div>
        </div>

        {/* Mobile search row */}
        <div className="px-5 pb-3 md:hidden">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9A9A9A]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (e.target.value.trim().length > 0 && activeInfoPage) {
                  leaveInfoPage();
                }
              }}
              placeholder="Поиск фильма или жанра"
              className="h-11 w-full rounded-full border border-white/[0.07] bg-[#1F1F1F] pl-10 pr-10 text-sm text-[#F5F5F5] placeholder:text-[#858585] focus:border-[#FFE01B]/70 focus:outline-none"
              aria-label="Поиск по каталогу"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9A9A9A]"
                aria-label="Очистить поиск"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      {activeInfoPage ? (
        <main className="min-h-[65vh]">
          <InfoPageView
            pageId={activeInfoPage}
            onBackToCatalog={resetToHome}
          />
        </main>
      ) : (
      <main className="mx-auto max-w-[1280px] px-5 pb-16 sm:px-8">
        <h1 className="sr-only">Кино Плюс — онлайн-кинотеатр</h1>
        {/* Genres section — always one horizontal swipeable row */}
        <section ref={genresRef} className="mt-4 scroll-mt-24">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-[24px] font-bold tracking-tight text-[#F5F5F5] sm:text-[28px]">
              Жанры
            </h2>

            <div className="hidden items-center gap-2 sm:flex">
              <button
                type="button"
                onClick={() => scrollGenresRow('left')}
                aria-label="Прокрутить жанры влево"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-white/[0.08] bg-[#1A1A1A] text-[#F5F5F5] transition-colors hover:bg-[#262626] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE01B]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollGenresRow('right')}
                aria-label="Прокрутить жанры вправо"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-white/[0.08] bg-[#1A1A1A] text-[#F5F5F5] transition-colors hover:bg-[#262626] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE01B]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div
            ref={genreScrollRef}
            className="no-scrollbar -mx-5 mt-3 flex snap-x snap-mandatory flex-nowrap gap-3.5 overflow-x-auto px-5 py-1.5 scroll-pl-5 sm:mx-0 sm:px-1 sm:scroll-pl-1"
          >
            {GENRES.map((genre) => {
              const isSelected = activeGenre === genre.id;
              return (
                <button
                  key={genre.id}
                  type="button"
                  onClick={() => handleGenreClick(genre.id)}
                  style={{
                    backgroundColor: genre.bgColor,
                    color: genre.textColor,
                  }}
                  className={`group relative flex h-[108px] w-[236px] shrink-0 snap-start cursor-pointer flex-col justify-between overflow-hidden rounded-[22px] p-5 text-left transition-transform duration-150 hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-white sm:h-[114px] sm:w-[272px] lg:w-[292px] ${
                    isSelected
                      ? 'ring-2 ring-white ring-offset-2 ring-offset-[#0F0F0F]'
                      : ''
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-6 -top-6 h-28 w-28 rotate-12 rounded-3xl"
                    style={{backgroundColor: genre.accentShapeColor}}
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute right-6 top-8 h-12 w-12 -rotate-12 rounded-xl"
                    style={{backgroundColor: genre.accentShapeColor}}
                  />

                  <div className="relative z-10 flex items-center justify-between">
                    <span className="font-display text-[21px] font-extrabold tracking-tight">
                      {genre.name}
                    </span>
                  </div>

                  <div className="relative z-10 flex items-center justify-between text-[13.5px] font-medium opacity-80">
                    <span>{genre.subtitle}</span>
                    <span className="tabular-nums">{genre.count}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Catalog section */}
        <section ref={catalogRef} className="mt-10 scroll-mt-24">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-baseline gap-3">
              <h2 className="font-display text-[24px] font-bold tracking-tight text-[#F5F5F5] sm:text-[28px]">
                {catalogHeading}
              </h2>
              {(activeGenre || searchQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveGenre(null);
                    setSearchQuery('');
                  }}
                  className="cursor-pointer whitespace-nowrap text-sm text-[#9A9A9A] transition-colors hover:text-[#FFE01B]"
                >
                  Сбросить
                </button>
              )}
            </div>

            <div
              className="flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-2xl border border-white/[0.07] bg-[#1A1A1A] p-1"
              role="tablist"
              aria-label="Фильтр каталога"
            >
              {(
                [
                  {id: 'all', label: 'Все'},
                  {id: 'film', label: 'Фильмы'},
                  {id: 'series', label: 'Сериалы'},
                  {id: 'saved', label: `Избранное (${savedIds.length})`},
                ] as const
              ).map((tab) => {
                const active = mediaFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setMediaFilter(tab.id)}
                    className={`cursor-pointer whitespace-nowrap rounded-xl px-3.5 py-2 text-[13.5px] font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE01B] ${
                      active
                        ? 'bg-[#FFE01B] font-semibold text-[#0F0F0F]'
                        : 'text-[#9A9A9A] hover:text-[#F5F5F5]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {filteredMovies.length === 0 ? (
            <div className="mt-8 flex flex-col items-center justify-center rounded-[24px] border border-white/[0.07] bg-[#1A1A1A] px-6 py-16 text-center">
              <p className="font-display text-lg font-semibold text-[#F5F5F5]">
                {mediaFilter === 'saved'
                  ? 'В избранном пока пусто'
                  : 'Ничего не нашлось'}
              </p>
              <p className="mt-1.5 text-sm text-[#9A9A9A]">
                {mediaFilter === 'saved'
                  ? 'Нажмите на значок закладки на любом фильме, чтобы вернуться к нему позже.'
                  : 'Попробуйте изменить запрос или сбросить выбранный жанр.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActiveGenre(null);
                  setMediaFilter('all');
                }}
                className="mt-6 cursor-pointer rounded-2xl bg-[#2A2A2A] px-5 py-2.5 text-sm font-medium text-[#F5F5F5] transition-colors hover:bg-[#363636]"
              >
                Показать весь каталог
              </button>
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-5">
              {filteredMovies.map((movie) => {
                const isSaved = savedIds.includes(movie.id);
                return (
                  <article key={movie.id} className="group flex flex-col">
                    <div className="relative aspect-[3/4] w-full overflow-hidden rounded-[20px] bg-[#1A1A1A]">
                      <button
                        type="button"
                        onClick={() => openMovie(movie, false)}
                        className="h-full w-full cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE01B]"
                        aria-label={`Открыть ${movie.title}`}
                      >
                        <PosterVisual
                          movie={movie}
                          className="transition-transform duration-200 ease-out group-hover:scale-[1.03]"
                        />
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSave(movie.id);
                        }}
                        aria-label={
                          isSaved
                            ? `Убрать «${movie.title}» из избранного`
                            : `Добавить «${movie.title}» в избранное`
                        }
                        className={`absolute right-2.5 top-2.5 flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl transition-opacity duration-150 focus:outline-none focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-[#FFE01B] ${
                          isSaved
                            ? 'bg-[#FFE01B] text-[#0F0F0F] opacity-100'
                            : 'bg-[#0F0F0F]/80 text-white opacity-0 backdrop-blur-sm hover:bg-[#0F0F0F] group-hover:opacity-100'
                        }`}
                      >
                        {isSaved ? (
                          <BookmarkCheck className="h-4 w-4" />
                        ) : (
                          <Bookmark className="h-4 w-4" />
                        )}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => openMovie(movie, false)}
                      className="mt-3 cursor-pointer text-left focus:outline-none"
                    >
                      <h3 className="font-display truncate text-[15.5px] font-semibold text-[#F5F5F5] transition-colors group-hover:text-[#FFE01B]">
                        {movie.title}
                      </h3>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[13px] text-[#9A9A9A]">
                        <span className="font-medium text-[#FFE01B] tabular-nums">
                          {movie.rating}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{movie.year}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{movie.genreLabel}</span>
                      </div>
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Quiet editorial spotlight banner — clean stacked card on mobile */}
        <section
          aria-label="Выбор редакции"
          className="mt-16 overflow-hidden rounded-[26px] border border-white/[0.07] bg-[#1A1A1A]"
        >
          <div className="grid grid-cols-1 items-stretch md:grid-cols-[1.15fr_0.85fr]">
            <div className="relative order-1 aspect-[16/10] w-full overflow-hidden bg-[#141414] md:order-2 md:aspect-auto md:min-h-[320px]">
              <PosterVisual movie={spotlightMovie} className="h-full w-full" />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-14 md:hidden"
                style={{
                  background:
                    'linear-gradient(180deg, transparent 0%, #1A1A1A 100%)',
                }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 hidden w-28 md:block"
                style={{
                  background:
                    'linear-gradient(90deg, #1A1A1A 0%, rgba(26,26,26,0.2) 55%, transparent 100%)',
                }}
              />
            </div>

            <div className="order-2 flex flex-col justify-center px-6 pb-8 pt-2 sm:px-9 md:order-1 md:p-11">
              <p className="text-[13px] font-medium text-[#FFE01B]">
                Выбор редакции
              </p>
              <h2
                className="font-display mt-2 text-2xl font-bold tracking-tight text-[#F5F5F5] sm:text-3xl"
                style={{textWrap: 'balance'}}
              >
                {spotlightMovie.title}
              </h2>
              <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-[#A8A8A8]">
                {spotlightMovie.description}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-[#888888]">
                <span className="tabular-nums">{spotlightMovie.year}</span>
                <span aria-hidden="true">·</span>
                <span>{spotlightMovie.country}</span>
                <span aria-hidden="true">·</span>
                <span>{spotlightMovie.duration}</span>
              </div>

              <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => openMovie(spotlightMovie, true)}
                  className="flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-[#FFE01B] px-6 py-3 font-display text-[14.5px] font-bold text-[#0F0F0F] transition-colors duration-150 hover:bg-[#FFEB47]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Смотреть
                </button>
                <button
                  type="button"
                  onClick={() => openMovie(spotlightMovie, false)}
                  className="cursor-pointer whitespace-nowrap rounded-2xl bg-[#2A2A2A] px-6 py-3 font-display text-[14.5px] font-semibold text-[#F5F5F5] transition-colors duration-150 hover:bg-[#353535]"
                >
                  Подробнее
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>
      )}

      <SiteFooter
        onHome={resetToHome}
        onGenres={scrollToGenres}
        onCatalog={scrollToCatalog}
        onSaved={() => {
          setMediaFilter('saved');
          setActiveGenre(null);
          scrollToCatalog();
        }}
        onOpenPage={openInfoPage}
      />

      {/* Slide-over navigation menu drawer */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-black/65 backdrop-blur-xs"
          onClick={() => setMenuOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Меню навигации"
        >
          <div
            className="flex h-full w-full max-w-xs flex-col border-l border-white/[0.08] bg-[#161616] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="font-display text-lg font-bold text-[#F5F5F5]">
                Меню
              </span>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl bg-[#242424] text-[#F5F5F5] hover:bg-[#303030]"
                aria-label="Закрыть меню"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {user && (
              <div className="mt-6 flex items-center gap-3 rounded-2xl bg-[#222222] p-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FFE01B] font-display text-sm font-bold text-[#0F0F0F]">
                  {user.name.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#F5F5F5]">
                    {user.name}
                  </p>
                  <p className="truncate text-xs text-[#9A9A9A]">{user.email}</p>
                </div>
              </div>
            )}

            <nav className="mt-6 flex flex-col gap-1.5">
              <button
                type="button"
                onClick={resetToHome}
                className="cursor-pointer rounded-xl px-3.5 py-2.5 text-left text-[15px] font-medium text-[#E6E6E6] transition-colors hover:bg-[#242424]"
              >
                Главная
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  scrollToGenres();
                }}
                className="cursor-pointer rounded-xl px-3.5 py-2.5 text-left text-[15px] font-medium text-[#E6E6E6] transition-colors hover:bg-[#242424]"
              >
                Жанры
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setMediaFilter('all');
                  setActiveGenre(null);
                  scrollToCatalog();
                }}
                className="cursor-pointer rounded-xl px-3.5 py-2.5 text-left text-[15px] font-medium text-[#E6E6E6] transition-colors hover:bg-[#242424]"
              >
                Все фильмы и сериалы
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setMediaFilter('saved');
                  setActiveGenre(null);
                  scrollToCatalog();
                }}
                className="flex cursor-pointer items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-[15px] font-medium text-[#E6E6E6] transition-colors hover:bg-[#242424]"
              >
                <span>Избранное</span>
                <span className="text-sm text-[#9A9A9A] tabular-nums">
                  {savedIds.length}
                </span>
              </button>
            </nav>

            <div className="mt-auto pt-6">
              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    setUser(null);
                    setMenuOpen(false);
                  }}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#242424] px-4 py-3 text-sm font-medium text-[#E6E6E6] transition-colors hover:bg-[#303030]"
                >
                  <LogOut className="h-4 w-4" />
                  Выйти
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setAuthOpen(true);
                  }}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#FFE01B] px-4 py-3 font-display text-sm font-bold text-[#0F0F0F] transition-colors hover:bg-[#FFEB47]"
                >
                  <User className="h-4 w-4" />
                  Войти в аккаунт
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Movie detail & interactive player modal */}
      <MovieModal
        movie={selectedMovie}
        startPlaying={startInPlayer}
        isSaved={selectedMovie ? savedIds.includes(selectedMovie.id) : false}
        onToggleSave={toggleSave}
        onClose={() => setSelectedMovie(null)}
      />

      {/* Sign in modal */}
      <AuthModal
        isOpen={authOpen}
        onClose={() => setAuthOpen(false)}
        onSignIn={setUser}
      />
    </div>
  );
}
