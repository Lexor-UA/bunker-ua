import React from 'react';
import type { Club, UserBadge } from '@/lib/types';
import { getPlayerPortraitUrl } from '@/lib/visual-assets';

export function isClubMemberByNickname(
  nickname?: string | null,
  badge?: UserBadge | null
): boolean {
  if (badge === 'BROTHERS_CLUB') return true;
  if (!nickname) return false;
  return nickname.startsWith('BRS_');
}

export function getSmartInitials(nickname?: string | null): string {
  if (!nickname) return 'UA';
  const clean = nickname.replace(/^BRS_/i, '').trim();
  if (!clean) return 'UA';
  const uppers = clean.match(/[A-ZА-ЯІЇЄҐ]/g);
  if (uppers && uppers.length >= 2) {
    return (uppers[0] + uppers[1]).toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

interface ClubCrestProps {
  club?: Club | null | undefined;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showName?: boolean;
  showStars?: boolean;
  nickname?: string | null;
  seedBadge?: string | null;
  badge?: UserBadge | null;
  avatarUrl?: string | null;
}

export function ClubCrest({
  club,
  size = 'md',
  showName = false,
  showStars = false,
  nickname = null,
  seedBadge = null,
  badge = null,
  avatarUrl = null,
}: ClubCrestProps) {
  const dims =
    size === 'sm'
      ? 'w-8 h-8 text-[0.58rem]'
      : size === 'lg'
        ? 'w-12 h-12 text-xs'
        : size === 'xl'
          ? 'w-16 h-16 text-sm'
          : 'w-10 h-10 text-[0.65rem]';

  if (!club) {
    const isClub = isClubMemberByNickname(nickname, badge);
    const isPatron = badge === 'PATRON_ZSU';
    const portraitSrc = nickname
      ? getPlayerPortraitUrl({
          nickname,
          avatarUrl,
          badge: badge ?? (isClub ? 'BROTHERS_CLUB' : 'NONE'),
        })
      : null;

    const ringTone = seedBadge
      ? 'border-emerald-400/60 shadow-[0_0_14px_rgba(16,185,129,0.28)]'
      : isClub
        ? 'border-amber-400/65 shadow-[0_0_14px_rgba(245,196,81,0.28)]'
        : isPatron
          ? 'border-cyan-400/60 shadow-[0_0_12px_rgba(34,211,238,0.22)]'
          : 'border-white/20';

    const tagLabel =
      seedBadge || (isClub ? 'BRS' : isPatron ? 'ЗСУ' : nickname ? getSmartInitials(nickname) : '1v1');

    return (
      <span className="inline-flex items-center gap-2">
        <span
          className={`${dims} relative inline-flex items-center justify-center rounded-xl border overflow-hidden shrink-0 bg-[#0B0F1A] ${ringTone}`}
          title={
            nickname
              ? `${nickname} • Ultimate Team 1v1`
              : 'Ultimate Team 1v1 • Очікується учасник'
          }
        >
          {portraitSrc ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={portraitSrc}
                alt={nickname || 'Гравець Бункера'}
                loading="lazy"
                className="w-full h-full object-cover object-center"
              />
              <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
              <span
                className={`pointer-events-none absolute bottom-0.5 right-0.5 px-1 py-[1px] rounded text-[0.52rem] font-mono font-black leading-none ${
                  seedBadge
                    ? 'bg-emerald-400 text-black'
                    : isClub
                      ? 'bg-amber-400 text-black'
                      : 'bg-black/75 text-white'
                }`}
              >
                {tagLabel}
              </span>
            </>
          ) : (
            <span className="font-mono font-extrabold text-sky-300">1v1</span>
          )}
        </span>
        {showName && (
          <span className="text-xs text-slate-400">Ultimate Team 1v1</span>
        )}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-2.5 min-w-0">
      <span
        className={`${dims} relative inline-flex items-center justify-center shrink-0 select-none`}
        title={`${club.name} (${club.stars}★ • OVR ${club.ovr})`}
      >
        <svg
          viewBox="0 0 40 44"
          className="w-full h-full drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)]"
          aria-hidden="true"
        >
          <path
            d="M20 2 L36 8 V21 C36 31.5 28.8 38.8 20 42 C11.2 38.8 4 31.5 4 21 V8 Z"
            fill={club.primaryColor}
            stroke="rgba(255,255,255,0.42)"
            strokeWidth="2"
          />
          <path
            d="M20 2 L36 8 V21 C36 31.5 28.8 38.8 20 42 Z"
            fill={club.secondaryColor}
            fillOpacity="0.84"
          />
          <path
            d="M20 5.5 L33 10.3 V20.8 C33 29.4 27.1 35.6 20 38.4 C12.9 35.6 7 29.4 7 20.8 V10.3 Z"
            fill="none"
            stroke="rgba(255,255,255,0.18)"
            strokeWidth="1"
          />
          <rect
            x="6"
            y="14"
            width="28"
            height="14"
            rx="3.5"
            fill="rgba(4, 7, 15, 0.86)"
            stroke="rgba(255,255,255,0.16)"
            strokeWidth="0.8"
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center font-mono font-extrabold tracking-tighter text-white drop-shadow">
          {club.shortCode}
        </span>
      </span>

      {showName && (
        <span className="flex flex-col min-w-0 leading-tight">
          <span className="text-sm font-semibold text-slate-100 truncate">
            {club.name}
          </span>
          {showStars && (
            <span className="text-[0.7rem] text-amber-300/90 font-mono">
              {club.stars}★ • OVR {club.ovr}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
