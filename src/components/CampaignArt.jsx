import React, { useEffect, useState } from 'react';
import {
  BookOpen,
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

export default function CampaignArt({ imageKey = 'education', imageUrl = '', category, alt = '', className = 'h-44' }) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [imageUrl]);

  const theme = THEMES[imageKey] || THEMES.education;
  const Icon = theme.Icon;
  const showPhoto = Boolean(imageUrl && imageUrl.trim() && !imgError);

  if (showPhoto) {
    return (
      <div className={`relative overflow-hidden bg-stone-200 ${className}`}>
        <img
          src={imageUrl}
          alt={alt || category || 'Campaign cover'}
          onError={() => setImgError(true)}
          className="h-full w-full object-cover"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />
        {category && (
          <span className="absolute bottom-3 left-3 rounded-full bg-black/55 px-3 py-0.5 text-[11px] font-semibold uppercase tracking-widest text-white backdrop-blur-sm">
            {category}
          </span>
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
