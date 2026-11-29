import React from 'react';
import Link from 'next/link';
import { ArrowUpRight, Award, Crown } from 'lucide-react';
import type { User } from '@/lib/types';
import { getEloDivision, getPlayerPortraitUrl } from '@/lib/visual-assets';
import { UaFlag } from './UaFlag';

interface ProPlayerCardProps {
  player: User;
  rank: 1 | 2 | 3;
}

export function ProPlayerCard({ player, rank }: ProPlayerCardProps) {
  const actualPlayed = player.wins + player.draws + player.losses;
  const totalMatches = Math.max(1, actualPlayed);
  const winRate =
    actualPlayed > 0 ? Math.round((player.wins / totalMatches) * 100) : 0;
  const portraitSrc = getPlayerPortraitUrl(player);
  const division = getEloDivision(player.eloRating);

  const theme =
    rank === 1
      ? {
          rankLabel: '#1 в Україні',
          border:
            'border-amber-400/45 hover:border-amber-300/80 shadow-[0_24px_60px_rgba(0,0,0,0.75)]',
          badge:
            'bg-gradient-to-r from-[#FDE68A] via-[#F5C451] to-[#D97706] text-[#040814]',
          accent: 'text-gold',
          ring: 'ring-amber-300/65',
        }
      : rank === 2
        ? {
            rankLabel: '#2 в Україні',
            border:
              'border-emerald-400/35 hover:border-emerald-300/75 shadow-[0_24px_60px_rgba(0,0,0,0.75)]',
            badge: 'bg-emerald-300 text-[#040814]',
            accent: 'text-emerald-300',
            ring: 'ring-emerald-300/60',
          }
        : {
            rankLabel: '#3 в Україні',
            border:
              'border-sky-400/35 hover:border-sky-300/70 shadow-[0_24px_60px_rgba(0,0,0,0.75)]',
            badge: 'bg-sky-300 text-[#040814]',
            accent: 'text-sky-300',
            ring: 'ring-sky-300/55',
          };

  return (
    <Link
      href={`/players/${encodeURIComponent(player.nickname)}`}
      className="block group"
    >
      <div
        className={`relative overflow-hidden rounded-[28px] border bg-[#070B14] transition-all duration-300 group-hover:-translate-y-1 ${theme.border}`}
      >
        {/* Top Photographic Athlete Banner */}
        <div className="relative h-44 w-full overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={portraitSrc}
            alt={player.nickname}
            loading="lazy"
            className="h-full w-full object-cover object-[50%_20%] transition-transform duration-500 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#070B14] via-[#070B14]/35 to-transparent" />

          <div className="absolute left-4 right-4 top-4 flex items-center justify-between gap-2">
            <span
              className={`px-3 py-1 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 shadow ${theme.badge}`}
            >
              {rank === 1 ? (
                <Crown className="w-3.5 h-3.5" />
              ) : (
                <Award className="w-3.5 h-3.5" />
              )}
              <span>{theme.rankLabel}</span>
            </span>

            <span className="rounded-full border border-white/20 bg-black/75 px-3 py-1 font-mono text-xs font-extrabold text-white backdrop-blur-md">
              ELO {player.eloRating}
            </span>
          </div>

          <div className="absolute bottom-3 left-5 right-5 flex items-end justify-between gap-2">
            <div className="min-w-0">
              <div
                style={{ color: division.color }}
                className="font-mono text-[10px] font-black uppercase tracking-widest"
              >
                {division.label}
              </div>
              <h3 className="font-display text-xl font-extrabold text-white truncate group-hover:text-amber-300 transition-colors">
                {player.nickname}
              </h3>
            </div>
            <div className="text-right shrink-0">
              <span
                className={`font-display text-xl font-black tabular-nums ${theme.accent}`}
              >
                {player.seasonPoints}
              </span>
              <span className="ml-1 text-[11px] text-slate-400 font-semibold">
                pts
              </span>
            </div>
          </div>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <div className="inline-flex items-center gap-1.5">
              <UaFlag className="w-3.5 h-2.5" />
              <span>
                {player.city} • {player.platform}
              </span>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-400 group-hover:text-white">
              <span>Паспорт</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="py-2 px-2 rounded-xl bg-white/[0.04] border border-white/[0.06]">
              <div className="font-mono text-sm font-extrabold text-white tabular-nums">
                {winRate}%
              </div>
              <div className="text-[0.65rem] text-slate-400 mt-0.5">Вінрейт</div>
            </div>

            <div className="py-2 px-2 rounded-xl bg-white/[0.04] border border-white/[0.06]">
              <div className="font-mono text-sm font-extrabold text-emerald-400 tabular-nums">
                {player.avgXg.toFixed(1)}
              </div>
              <div className="text-[0.65rem] text-slate-400 mt-0.5">AI xG/матч</div>
            </div>

            <div className="py-2 px-2 rounded-xl bg-white/[0.04] border border-white/[0.06]">
              <div className="font-mono text-sm font-extrabold text-white tabular-nums">
                {player.goalsFor}:{player.goalsAgainst}
              </div>
              <div className="text-[0.65rem] text-slate-400 mt-0.5">Голи</div>
            </div>
          </div>
        </div>
      </div>
    </Link>
  );
}
