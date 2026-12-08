import React from 'react';
import Link from 'next/link';
import { ArrowRight, Trophy } from 'lucide-react';
import {
  getLeaderboard,
  getPickemData,
  listTournaments,
} from '@/lib/tournament-engine';
import { BUNKER_MEDIA } from '@/lib/visual-assets';
import { LeaderboardClient } from '@/components/LeaderboardClient';
import { ProPlayerCard } from '@/components/ProPlayerCard';
import { UaFlag } from '@/components/UaFlag';

export const dynamic = 'force-dynamic';

export default function LeaderboardPage() {
  const players = getLeaderboard();
  const top3 = players.slice(0, 3);
  const tournaments = listTournaments();
  const liveOrLatestCup =
    tournaments.find((t) => t.status === 'PLAYOFF') ??
    tournaments.find((t) => t.status === 'GROUP_STAGE') ??
    tournaments[0] ??
    null;
  const openCup =
    tournaments.find((t) => t.status === 'REGISTRATION' && t.cupType === 'MONTHLY') ??
    tournaments.find((t) => t.status === 'REGISTRATION') ??
    liveOrLatestCup;
  const { leaderboard: pickemLeaders } = liveOrLatestCup
    ? getPickemData(liveOrLatestCup.id, null)
    : { leaderboard: [] };

  return (
    <div className="max-w-[1520px] mx-auto px-4 sm:px-8 lg:px-12 pt-8 sm:pt-10 space-y-12 pb-12">
      {/* 1. VISUAL BUNKER LEADERBOARD HERO */}
      <section className="relative overflow-hidden rounded-[32px] border border-amber-400/25 bg-[#060912] p-7 sm:p-10 shadow-2xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={BUNKER_MEDIA.heroDuelAlt}
          alt="BUNKER 1v1 Leaderboard"
          className="absolute inset-0 h-full w-full object-cover opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#050811] via-[#050811]/85 to-black/40" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-black/65 border border-amber-400/35 text-xs font-bold text-amber-300 backdrop-blur-md">
              <UaFlag className="w-3.5 h-2.5" />
              <span>Сезон 2026/27 • Національний рейтинг + ELO + Оракули</span>
            </div>

            <h1 className="font-display text-3xl sm:text-4xl font-black text-white tracking-[-0.03em]">
              Таблиця лідерів <span className="text-amber-300">BUNKER FC 1v1</span>
            </h1>

            <p className="text-sm text-slate-200 leading-relaxed">
              Динамічний рейтинг ELO, AI-телеметрія Expected Goals (xG), турнір
              прогнозистів Pick’em та пошана меценатів Банки ЗСУ.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href={openCup ? `/tournaments/${openCup.slug}` : '/tournaments'}
              className="px-6 py-3.5 rounded-full bg-gradient-to-r from-[#FDE68A] via-[#F5C451] to-[#D97706] text-[#040814] hover:brightness-110 text-xs sm:text-sm font-black inline-flex items-center gap-2 transition-all shadow-[0_12px_28px_rgba(245,196,81,0.35)]"
            >
              <Trophy className="w-4 h-4" />
              <span>Зайняти капсулу в турнірі</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* 2. PHOTOGRAPHIC TOP-3 PODIUM */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {([1, 2, 3] as const).map((slotRank, idx) => {
          const p = top3[idx];
          if (p) {
            return <ProPlayerCard key={p.id} player={p} rank={slotRank} />;
          }
          return null;
        })}
      </section>

      {/* 3. MULTI-TAB RANKING TABLE (SEASON / ELO / PICK'EM / ZSU PATRONS) */}
      <LeaderboardClient players={players} pickemLeaders={pickemLeaders} />
    </div>
  );
}
