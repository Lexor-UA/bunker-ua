'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Crown,
  HeartHandshake,
  Search,
  Sparkles,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import type { PickemLeaderboardRow, PlatformType, User } from '@/lib/types';
import { getEloDivision } from '@/lib/visual-assets';
import { PlayerAvatar } from './PlayerAvatar';
import { UaFlag } from './UaFlag';

interface LeaderboardClientProps {
  players: User[];
  pickemLeaders?: PickemLeaderboardRow[];
}

export function LeaderboardClient({
  players,
  pickemLeaders = [],
}: LeaderboardClientProps) {
  const [boardTab, setBoardTab] = useState<
    'SEASON' | 'ELO' | 'PICKEM' | 'PATRONS'
  >('SEASON');
  const [query, setQuery] = useState('');
  const [platformFilter, setPlatformFilter] = useState<'ALL' | PlatformType>(
    'ALL'
  );
  const [divisionFilter, setDivisionFilter] = useState<
    'ALL' | 'ELITE' | 'PRO' | 'CHALLENGER'
  >('ALL');

  const sortedPlayers = useMemo(() => {
    const copy = [...players];
    if (boardTab === 'ELO') {
      copy.sort((a, b) => b.eloRating - a.eloRating || b.wins - a.wins);
    } else if (boardTab === 'PATRONS') {
      copy.sort(
        (a, b) =>
          b.totalDonatedKopiyky - a.totalDonatedKopiyky ||
          b.seasonPoints - a.seasonPoints
      );
    }
    return copy.map((p, index) => ({
      player: p,
      globalRank: index + 1,
    }));
  }, [players, boardTab]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sortedPlayers.filter(({ player }) => {
      if (platformFilter !== 'ALL' && player.platform !== platformFilter) {
        return false;
      }
      if (divisionFilter !== 'ALL') {
        const divShort = getEloDivision(player.eloRating).short;
        if (divShort !== divisionFilter) return false;
      }
      if (!q) return true;
      return (
        player.nickname.toLowerCase().includes(q) ||
        player.city.toLowerCase().includes(q) ||
        player.eaId.toLowerCase().includes(q)
      );
    });
  }, [sortedPlayers, query, platformFilter, divisionFilter]);

  return (
    <section className="glass-panel rounded-[32px] border border-white/[0.12] overflow-hidden">
      {/* Top 4-Mode Switcher */}
      <div className="p-5 sm:p-6 border-b border-white/[0.08] flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-[#060913]/80">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'SEASON', label: 'Рейтинг Сезону', icon: Trophy },
              { id: 'ELO', label: 'Дивізіони ELO & xG', icon: Swords },
              { id: 'PICKEM', label: 'Оракули Pick’em', icon: Sparkles },
              { id: 'PATRONS', label: 'Меценати ЗСУ', icon: HeartHandshake },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setBoardTab(t.id)}
                className={`px-4 py-2 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
                  boardTab === t.id
                    ? 'bg-gradient-to-r from-[#FDE68A] via-[#F5C451] to-[#D97706] text-[#040814]'
                    : 'bg-white/[0.05] text-slate-300 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {boardTab !== 'PICKEM' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[#040814] border border-white/10">
              {(['ALL', 'PS5', 'PC', 'XBOX'] as const).map((plat) => (
                <button
                  key={plat}
                  type="button"
                  onClick={() => setPlatformFilter(plat)}
                  className={`px-3 py-1 rounded-full text-[11px] font-extrabold transition ${
                    platformFilter === plat
                      ? 'bg-white text-[#040814]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {plat === 'ALL' ? 'Усі' : plat}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[#040814] border border-white/10">
              {(['ALL', 'ELITE', 'PRO', 'CHALLENGER'] as const).map((divKey) => (
                <button
                  key={divKey}
                  type="button"
                  onClick={() => setDivisionFilter(divKey)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold transition ${
                    divisionFilter === divKey
                      ? 'bg-amber-400 text-[#040814]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {divKey === 'ALL'
                    ? 'Усі див.'
                    : divKey === 'ELITE'
                      ? '👑 ELITE'
                      : divKey === 'PRO'
                        ? '⚡ PRO'
                        : '🛡️ CHAL'}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-52">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                aria-label="Пошук гравця"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Нікнейм або місто..."
                className="w-full pl-9 pr-8 py-2 rounded-full bg-[#040814] border border-white/15 text-xs font-medium text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-300"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Очистити пошук"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* PICK'EM ORACLES TABLE */}
      {boardTab === 'PICKEM' ? (
        <div className="p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
            <span>
              Бали за точні прогнози сітки Плей-офф (QF = +10, SF = +25, Фінал = +50)
            </span>
            <Link
              href="/tournaments/october-cup-2026"
              className="font-extrabold text-amber-300 hover:underline"
            >
              Зробити власний прогноз у сітці Турніру #1 →
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {pickemLeaders.map((row, idx) => (
              <Link
                key={row.userId}
                href={`/players/${encodeURIComponent(row.nickname)}`}
                className="flex items-center justify-between gap-3 rounded-2xl border border-white/15 bg-white/[0.03] p-4 hover:border-amber-400/45 transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-7 h-7 rounded-full bg-amber-400/20 text-amber-300 font-mono text-xs font-black flex items-center justify-center shrink-0">
                    #{idx + 1}
                  </span>
                  <PlayerAvatar
                    nickname={row.nickname}
                    badge={row.badge}
                    size="md"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-white truncate">
                      {row.nickname}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400">
                      Точних прогнозів: {row.correctPicks} / {row.totalPicks}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono text-lg font-black text-emerald-400">
                    {row.pointsEarned}
                  </div>
                  <div className="text-[10px] font-mono text-slate-400">PTS</div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      ) : filteredRows.length === 0 ? (
        <div className="p-12 text-center text-sm text-slate-400">
          Гравців за вашим запитом не знайдено
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] bg-[#040814]/60 text-[0.68rem] font-mono uppercase tracking-wider text-slate-400">
                <th className="py-3 pl-3 sm:pl-6 pr-2 sm:pr-3">#</th>
                <th className="py-3 px-2 sm:px-3">Гравець</th>
                <th className="py-3 px-2 sm:px-3 hidden sm:table-cell">
                  {boardTab === 'ELO' ? 'Різниця голів' : 'Дивізіон ELO'}
                </th>
                <th className="py-3 px-3 hidden lg:table-cell">Місто / Консоль</th>
                <th className="py-3 px-2 sm:px-3 text-center">Матчі</th>
                <th className="py-3 px-3 text-center hidden md:table-cell">AI Телеметрія</th>
                <th className="py-3 px-3 text-center hidden md:table-cell">Статус</th>
                <th className="py-3 pl-2 pr-3 sm:pr-6 text-right">
                  {boardTab === 'PATRONS'
                    ? 'Донат ЗСУ'
                    : boardTab === 'ELO'
                      ? 'ELO'
                      : 'Очки'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05] text-xs sm:text-sm">
              {filteredRows.map(({ player: p, globalRank }) => {
                const totalGames = Math.max(1, p.wins + p.draws + p.losses);
                const winRate = Math.round((p.wins / totalGames) * 100);
                const inTop16 = globalRank <= 16;
                const div = getEloDivision(p.eloRating);
                const gd = p.goalsFor - p.goalsAgainst;
                const isPatron =
                  p.badge === 'PATRON_ZSU' || p.totalDonatedKopiyky >= 10000;

                return (
                  <tr
                    key={p.id}
                    className="hover:bg-white/[0.03] transition-colors"
                  >
                    <td className="py-3 pl-3 sm:pl-6 pr-2 sm:pr-3 font-mono font-extrabold tabular-nums">
                      <span
                        className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full inline-flex items-center justify-center text-[11px] sm:text-xs ${
                          globalRank === 1
                            ? 'bg-amber-400 text-[#040814]'
                            : globalRank === 2
                              ? 'bg-emerald-300 text-[#040814]'
                              : globalRank === 3
                                ? 'bg-sky-300 text-[#040814]'
                                : 'bg-white/[0.06] text-slate-300'
                        }`}
                      >
                        {globalRank}
                      </span>
                    </td>

                    <td className="py-3 px-2 sm:px-3">
                      <Link
                        href={`/players/${encodeURIComponent(p.nickname)}`}
                        className="flex items-center gap-2 sm:gap-3 group"
                      >
                        <PlayerAvatar
                          id={p.id}
                          nickname={p.nickname}
                          avatarUrl={p.avatarUrl}
                          badge={p.badge}
                          eloRating={p.eloRating}
                          isReadyNow={p.isReadyNow}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-extrabold text-white group-hover:text-amber-300 truncate max-w-[115px] sm:max-w-none transition-colors">
                              {p.nickname}
                            </span>
                            {isPatron && (
                              <span
                                title="Меценат ЗСУ (Project Ukraine)"
                                className="px-1.5 py-0.5 rounded-full bg-sky-400/15 border border-sky-400/35 text-[9px] font-mono font-bold text-sky-200 hidden sm:inline-flex"
                              >
                                🎖️ ЗСУ
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] font-mono text-slate-400">
                            {p.platform} • {p.eloRating} ELO
                          </div>
                        </div>
                      </Link>
                    </td>

                    <td className="py-3 px-2 sm:px-3 font-mono text-xs hidden sm:table-cell">
                      {boardTab === 'ELO' ? (
                        <span
                          className={`font-extrabold ${
                            gd > 0
                              ? 'text-emerald-300'
                              : gd < 0
                                ? 'text-rose-300'
                                : 'text-slate-300'
                          }`}
                        >
                          {gd > 0 ? `+${gd}` : gd} ({p.goalsFor}:{p.goalsAgainst})
                        </span>
                      ) : (
                        <>
                          <span
                            style={{ color: div.color }}
                            className="font-extrabold"
                          >
                            {p.eloRating}
                          </span>{' '}
                          <span className="text-[10px] text-slate-400">
                            ({div.short})
                          </span>
                        </>
                      )}
                    </td>

                    <td className="py-3 px-3 text-xs hidden lg:table-cell">
                      <div className="inline-flex items-center gap-2">
                        <UaFlag className="w-3.5 h-2.5" />
                        <span className="text-slate-200">{p.city}</span>
                        <span className="px-2 py-0.5 rounded-md bg-white/[0.06] font-mono text-[0.65rem] text-slate-300">
                          {p.platform}
                        </span>
                      </div>
                    </td>

                    <td className="py-3 px-2 sm:px-3 text-center font-mono text-[11px] sm:text-xs tabular-nums">
                      <span className="font-extrabold text-white">
                        {winRate}%
                      </span>{' '}
                      <span className="text-slate-400 hidden sm:inline">
                        ({p.wins}В • {p.draws}Н • {p.losses}П)
                      </span>
                    </td>

                    <td className="py-3 px-3 text-center font-mono text-xs text-emerald-300 tabular-nums hidden md:table-cell">
                      xG {p.avgXg.toFixed(1)} • {p.avgPossession}%
                    </td>

                    <td className="py-3 px-3 text-center hidden md:table-cell">
                      {p.qualifiedAnnual ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[0.65rem] font-extrabold bg-amber-400/15 text-amber-300 border border-amber-400/35">
                          <Crown className="w-3 h-3" />
                          Чемпіон
                        </span>
                      ) : inTop16 ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[0.65rem] font-bold bg-sky-400/15 text-sky-200 border border-sky-400/25">
                          <CheckCircle2 className="w-3 h-3" />
                          ТОП-16
                        </span>
                      ) : (
                        <span className="text-xs text-slate-500">—</span>
                      )}
                    </td>

                    <td className="py-3 pl-2 pr-3 sm:pr-6 text-right font-mono font-extrabold">
                      {boardTab === 'PATRONS' ? (
                        <span className="text-xs sm:text-sm text-emerald-400 tabular-nums">
                          {Math.round(p.totalDonatedKopiyky / 100).toLocaleString(
                            'uk-UA'
                          )}{' '}
                          ₴
                        </span>
                      ) : boardTab === 'ELO' ? (
                        <span className="text-xs sm:text-sm text-amber-300 tabular-nums">
                          {p.eloRating}
                        </span>
                      ) : (
                        <span className="text-xs sm:text-sm text-amber-300 tabular-nums">
                          {p.seasonPoints}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
