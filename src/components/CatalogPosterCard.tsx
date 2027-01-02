import {useState} from 'react';
import {Bookmark, BookmarkCheck, Film} from 'lucide-react';
import type {CatalogTitle} from '../lib/kinoApi';

interface CatalogPosterCardProps {
  item: CatalogTitle;
  isSaved: boolean;
  priority?: boolean;
  onOpen: (item: CatalogTitle) => void;
  onToggleSave: (item: CatalogTitle) => void;
  onPrefetch?: (item: CatalogTitle) => void;
}

export function CatalogPosterCard({
  item,
  isSaved,
  priority = false,
  onOpen,
  onToggleSave,
  onPrefetch,
}: CatalogPosterCardProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const handlePrefetch = () => {
    onPrefetch?.(item);
  };

  return (
    <article
      className="group flex flex-col"
      onMouseEnter={handlePrefetch}
      onFocus={handlePrefetch}
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-[20px] bg-[#1A1A1A]">
        <button
          type="button"
          onClick={() => onOpen(item)}
          className="h-full w-full cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE01B]"
          aria-label={`Открыть ${item.title}`}
        >
          {item.posterUrl && !imgFailed ? (
            <img
              src={item.posterUrl}
              alt={`Постер: ${item.title}`}
              referrerPolicy="no-referrer"
              loading={priority ? 'eager' : 'lazy'}
              decoding="async"
              fetchPriority={priority ? 'high' : 'auto'}
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full flex-col justify-between bg-[#1A1A1A] p-4 transition-colors group-hover:bg-[#222222]">
              <div className="flex items-center justify-between text-xs text-[#808080]">
                <span className="tabular-nums">{item.year ?? '—'}</span>
                <Film className="h-3.5 w-3.5" aria-hidden="true" />
              </div>
              <div>
                <p className="font-display line-clamp-3 text-[15px] font-bold leading-snug text-[#F5F5F5]">
                  {item.title}
                </p>
                <p className="mt-1 text-xs text-[#8A8A8A]">
                  {item.isAnime ? 'Аниме' : item.mediaType === 'tv' ? 'Сериал' : 'Фильм'}
                </p>
              </div>
            </div>
          )}
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSave(item);
          }}
          aria-label={
            isSaved
              ? `Убрать «${item.title}» из избранного`
              : `Добавить «${item.title}» в избранное`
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
        onClick={() => onOpen(item)}
        className="mt-2.5 cursor-pointer text-left focus:outline-none"
      >
        <h3 className="font-display truncate text-[15px] font-semibold text-[#F5F5F5] transition-colors group-hover:text-[#FFE01B]">
          {item.title}
        </h3>
        <div className="mt-0.5 flex items-center gap-1.5 text-[13px] text-[#9A9A9A]">
          {item.rating && (
            <>
              <span className="font-medium text-[#FFE01B] tabular-nums">
                {item.rating}
              </span>
              <span aria-hidden="true">·</span>
            </>
          )}
          {item.year && (
            <>
              <span className="tabular-nums">{item.year}</span>
              <span aria-hidden="true">·</span>
            </>
          )}
          <span className="truncate">
            {item.isAnime ? 'Аниме' : item.mediaType === 'tv' ? 'Сериал' : 'Фильм'}
          </span>
        </div>
      </button>
    </article>
  );
}
