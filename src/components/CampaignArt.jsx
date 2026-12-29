import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Droplets,
  HeartPulse,
  ShieldAlert,
  Sprout,
  Users,
  Utensils,
} from 'lucide-react';

const THEMES = {
  education: {
    bg: 'from-[#134E4A] via-[#1E645C] to-[#2E7D73]',
    accent: '#F4CEAA',
    Icon: BookOpen,
    pattern: 'M0 80 Q80 40 160 80 T320 80',
  },
  healthcare: {
    bg: 'from-[#1A4B5E] via-[#1E6478] to-[#3B8296]',
    accent: '#FCD9BD',
    Icon: HeartPulse,
    pattern: 'M0 70 L70 70 L95 35 L120 100 L145 55 L170 70 L320 70',
  },
  water: {
    bg: 'from-[#124559] via-[#1F6E8C] to-[#3E97B5]',
    accent: '#CCFBF1',
    Icon: Droplets,
    pattern: 'M0 60 Q40 35 80 60 T160 60 T240 60 T320 60',
  },
  food: {
    bg: 'from-[#8C4716] via-[#B45E21] to-[#D98236]',
    accent: '#FEF3C7',
    Icon: Utensils,
    pattern: 'M0 85 Q80 50 160 85 T320 85',
  },
  relief: {
    bg: 'from-[#6B2D3E] via-[#8E3A4B] to-[#B8525F]',
    accent: '#FDE68A',
    Icon: ShieldAlert,
    pattern: 'M0 75 L80 45 L160 75 L240 45 L320 75',
  },
  environment: {
    bg: 'from-[#1B4332] via-[#2D6A4F] to-[#40916C]',
    accent: '#D8F3DC',
    Icon: Sprout,
    pattern: 'M0 90 Q100 35 200 75 T320 45',
  },
  community: {
    bg: 'from-[#3D405B] via-[#4F5D75] to-[#6F829E]',
    accent: '#F4D35E',
    Icon: Users,
    pattern: 'M0 80 Q60 45 120 80 T240 80 T320 60',
  },
};

export default function CampaignArt({
  imageKey = 'education',
  imageUrl = '',
  imageUrls = [],
  category,
  alt = '',
  className = 'h-44',
}) {
  const [failedSet, setFailedSet] = useState(() => new Set());
  const [index, setIndex] = useState(0);
  const touchStartX = useRef(null);

  const normalizedList = useMemo(() => {
    const arr = Array.isArray(imageUrls) && imageUrls.length > 0
      ? imageUrls
      : imageUrl
      ? [imageUrl]
      : [];
    return arr
      .map((u) => (typeof u === 'string' ? u.trim() : ''))
      .filter(Boolean)
      .slice(0, 5);
  }, [imageUrls, imageUrl]);

  const validSlides = useMemo(
    () => normalizedList.filter((u) => !failedSet.has(u)),
    [normalizedList, failedSet]
  );

  useEffect(() => {
    setFailedSet(new Set());
    setIndex(0);
  }, [normalizedList.join('|')]);

  useEffect(() => {
    if (index >= validSlides.length && validSlides.length > 0) {
      setIndex(0);
    }
  }, [index, validSlides.length]);

  const theme = THEMES[imageKey] || THEMES.education;
  const Icon = theme.Icon;

  if (validSlides.length > 0) {
    const multiple = validSlides.length > 1;
    const goPrev = (e) => {
      e.preventDefault();
      e.stopPropagation();
      setIndex((i) => (i - 1 + validSlides.length) % validSlides.length);
    };
    const goNext = (e) => {
      e.preventDefault();
      e.stopPropagation();
      setIndex((i) => (i + 1) % validSlides.length);
    };
    const goTo = (e, target) => {
      e.preventDefault();
      e.stopPropagation();
      setIndex(target);
    };

    const onTouchStart = (e) => {
      touchStartX.current = e.touches[0]?.clientX ?? null;
    };
    const onTouchEnd = (e) => {
      if (!multiple || touchStartX.current === null) return;
      const dx = (e.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
      touchStartX.current = null;
      if (Math.abs(dx) > 40) {
        if (dx < 0) setIndex((i) => (i + 1) % validSlides.length);
        else setIndex((i) => (i - 1 + validSlides.length) % validSlides.length);
      }
    };

    return (
      <div
        className={`group relative overflow-hidden bg-stone-200 select-none ${className}`}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        {/* Sliding track */}
        <div
          className="flex h-full w-full transition-transform duration-500 ease-out"
          style={{ transform: `translateX(-${index * 100}%)` }}
        >
          {validSlides.map((src, i) => (
            <img
              key={`${src.slice(0, 48)}-${i}`}
              src={src}
              alt={`${alt || category || 'Campaign'} — slide ${i + 1}`}
              onError={() =>
                setFailedSet((prev) => {
                  const next = new Set(prev);
                  next.add(src);
                  return next;
                })
              }
              className="h-full w-full shrink-0 object-cover"
            />
          ))}
        </div>

        {/* Gradient scrim */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-black/10" />

        {/* Slide counter badge */}
        {multiple && (
          <span className="absolute left-3 top-3 rounded-full bg-black/55 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
            {index + 1} / {validSlides.length}
          </span>
        )}

        {/* Category pill */}
        {category && (
          <span className="absolute bottom-3 left-3 rounded-full bg-black/55 px-3 py-0.5 text-[11px] font-semibold uppercase tracking-widest text-white backdrop-blur-sm">
            {category}
          </span>
        )}

        {/* Prev / Next arrows */}
        {multiple && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous campaign image"
              className="absolute left-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white opacity-90 backdrop-blur-sm transition-all hover:bg-black/70 sm:opacity-0 sm:group-hover:opacity-100"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Next campaign image"
              className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white opacity-90 backdrop-blur-sm transition-all hover:bg-black/70 sm:opacity-0 sm:group-hover:opacity-100"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            {/* Pagination dots */}
            <div className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-full bg-black/35 px-2 py-1 backdrop-blur-sm">
              {validSlides.map((_u, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={(e) => goTo(e, i)}
                  aria-label={`View slide ${i + 1}`}
                  className={`h-1.5 rounded-full transition-all ${
                    i === index ? 'w-4 bg-white' : 'w-1.5 bg-white/55 hover:bg-white/85'
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br ${theme.bg} ${className} flex items-center justify-center`}
    >
      <svg
        viewBox="0 0 320 120"
        className="absolute inset-0 h-full w-full opacity-20"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <circle cx="270" cy="24" r="56" fill={theme.accent} opacity="0.35" />
        <circle cx="48" cy="108" r="42" fill="#FFFFFF" opacity="0.2" />
        <path d={theme.pattern} stroke={theme.accent} strokeWidth="2.5" fill="none" />
      </svg>
      <div className="relative z-10 flex flex-col items-center gap-2 text-white">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/30 backdrop-blur-sm">
          <Icon className="h-7 w-7" />
        </div>
        {category && (
          <span className="rounded-full bg-black/20 px-3 py-0.5 text-[11px] font-semibold uppercase tracking-widest text-white/95 backdrop-blur-sm">
            {category}
          </span>
        )}
      </div>
    </div>
  );
}
