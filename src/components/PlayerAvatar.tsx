'use client';

import { getPlayerPortraitUrl } from '@/lib/visual-assets';
import type { UserBadge } from '@/lib/types';

interface PlayerAvatarProps {
  id?: string;
  nickname: string;
  avatarUrl?: string | null;
  avatarColor?: string;
  badge?: UserBadge;
  eloRating?: number;
  isReadyNow?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_MAP = {
  xs: 'h-7 w-7 rounded-lg text-[10px]',
  sm: 'h-9 w-9 rounded-xl text-xs',
  md: 'h-11 w-11 rounded-xl text-sm',
  lg: 'h-14 w-14 rounded-2xl text-base',
  xl: 'h-20 w-20 rounded-2xl text-xl',
};

export function PlayerAvatar({
  id,
  nickname,
  avatarUrl,
  avatarColor = '#00F59B',
  badge = 'NONE',
  eloRating = 1200,
  isReadyNow = false,
  size = 'md',
  className = '',
}: PlayerAvatarProps) {
  const src = getPlayerPortraitUrl({
    id,
    nickname,
    avatarUrl,
    badge,
    eloRating,
  });

  const ringClass =
    badge === 'BROTHERS_CLUB'
      ? 'ring-2 ring-amber-400/75 shadow-[0_0_16px_rgba(245,196,81,0.35)]'
      : badge === 'PATRON_ZSU'
        ? 'ring-2 ring-emerald-400/75 shadow-[0_0_16px_rgba(0,245,155,0.3)]'
        : 'ring-1 ring-white/20';

  return (
    <div
      className={`relative shrink-0 overflow-hidden bg-slate-900 ${SIZE_MAP[size]} ${ringClass} ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={nickname}
        loading="lazy"
        className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
      />
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent"
      />
      <span
        style={{ color: avatarColor }}
        className="pointer-events-none absolute bottom-0.5 right-1 font-mono text-[9px] font-black tracking-tighter drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]"
      >
        {nickname.replace(/^BRS_/i, '').slice(0, 2).toUpperCase()}
      </span>
      {isReadyNow && (
        <span
          title="Біля консолі ЗАРАЗ"
          className="absolute left-1 top-1 h-2.5 w-2.5 rounded-full border border-black bg-emerald-400 shadow-[0_0_8px_#00F59B]"
        />
      )}
    </div>
  );
}
