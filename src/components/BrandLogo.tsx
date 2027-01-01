interface BrandLogoProps {
  onClick?: () => void;
  className?: string;
}

export function BrandLogo({onClick, className = 'h-7 sm:h-8'}: BrandLogoProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex shrink-0 cursor-pointer items-center whitespace-nowrap rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE01B]"
      aria-label="Кино Плюс — на главную"
    >
      <img
        src="/assets/kino-plus-wordmark.png"
        alt="Кино Плюс"
        className={`${className} w-auto select-none object-contain`}
        draggable={false}
      />
    </button>
  );
}
