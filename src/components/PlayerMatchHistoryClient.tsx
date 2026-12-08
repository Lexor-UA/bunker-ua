'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Swords } from 'lucide-react';
import type { Match, User } from '@/lib/types';
import { ClubCrest } from './ClubCrest';
import { MatchRoomModal } from './MatchRoomModal';

interface PlayerMatchHistoryClientProps {
  matches: Match[];
  player: User;
  currentUser: User | null;
}

export function PlayerMatchHistoryClient({
  matches,
  player,
  currentUser,
}: PlayerMatchHistoryClientProps) {
  const [selectedMatch, setSelectedMatch] = useState<Match | null>(null);

  if (matches.length === 0) {
    return (
      <div className="p-6 rounded-[24px] bg-[#10121A]/65 border border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="text-xs text-slate-300">
          Офіційні матчі з&apos;являться тут одразу після жеребкування або
          початку туру обраного кубка.
        </div>
        <Link
          href="/tournaments"
          className="px-4 py-2 rounded-full bg-white/[0.08] hover:bg-white hover:text-[#09090B] text-xs font-extrabold text-white shrink-0 transition-colors"
        >
          Переглянути календар →
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-2.5">
        {matches.map((m) => {
          const isP1 = m.player1Id === player.id;
          const myScore = isP1 ? m.score1 : m.score2;
          const oppScore = isP1 ? m.score2 : m.score1;
          const myPen = isP1 ? m.penalties1 : m.penalties2;
          const oppPen = isP1 ? m.penalties2 : m.penalties1;
          const myClub = isP1 ? m.player1?.club : m.player2?.club;
          const opponent = isP1 ? m.player2 : m.player1;

          let outcome: 'WIN' | 'DRAW' | 'LOSS' | 'SCHEDULED' = 'SCHEDULED';
          if (
            m.status === 'COMPLETED' &&
            myScore !== null &&
            oppScore !== null
          ) {
            if (myScore > oppScore) outcome = 'WIN';
            else if (myScore < oppScore) outcome = 'LOSS';
            else if (myPen !== null && oppPen !== null) {
              outcome = myPen > oppPen ? 'WIN' : 'LOSS';
            } else {
              outcome = 'DRAW';
            }
          }

          const stageBadge =
            m.stage === 'SWISS'
              ? `Swiss ЛЧ • Тур ${m.roundNumber}`
              : m.stage === 'GROUP'
                ? `Група ${m.groupName} • Тур ${m.roundNumber}`
                : m.playoffRound === 'FINAL'
                  ? 'Гранд-Фінал'
                  : m.playoffRound === 'THIRD'
                    ? 'Матч за 3-тє місце'
                    : m.playoffRound === 'SF'
                      ? '1/2 фіналу'
                      : m.playoffRound === 'QF'
                        ? '1/4 фіналу'
                        : '1/8 фіналу';

          return (
            <div
              key={m.id}
              onClick={() => setSelectedMatch(m)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedMatch(m);
                }
              }}
              className="p-4 rounded-[22px] bg-[#10121A]/70 hover:bg-[#141824]/90 border border-white/10 hover:border-amber-400/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`px-2.5 py-1 rounded-full text-[0.62rem] font-mono font-extrabold shrink-0 ${
                    outcome === 'WIN'
                      ? 'bg-emerald-400/15 text-pitch border border-emerald-400/30'
                      : outcome === 'LOSS'
                        ? 'bg-[#FF5C39]/15 text-[#FF7A5C] border border-[#FF5C39]/30'
                        : outcome === 'DRAW'
                          ? 'bg-white/10 text-slate-200 border border-white/15'
                          : 'bg-amber-400/15 text-gold border border-amber-400/30'
                  }`}
                >
                  {outcome === 'WIN'
                    ? 'ПЕРЕМОГА'
                    : outcome === 'LOSS'
                      ? 'ПОРАЗКА'
                      : outcome === 'DRAW'
                        ? 'НІЧИЯ'
                        : m.status === 'DISPUTED'
                          ? 'VAR СПІР'
                          : 'ОЧІКУЄТЬСЯ'}
                </span>

                <div className="min-w-0">
                  <div className="text-[0.68rem] text-slate-400 truncate">
                    <Link
                      href={`/tournaments/${m.tournamentSlug}`}
                      onClick={(e) => e.stopPropagation()}
                      className="hover:text-white transition-colors"
                    >
                      {m.tournamentTitle}
                    </Link>{' '}
                    • <span className="text-slate-300">{stageBadge}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 mt-1">
                    <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-white">
                      <ClubCrest
                        club={myClub}
                        nickname={player.nickname}
                        badge={player.badge}
                        avatarUrl={player.avatarUrl}
                        size="sm"
                      />
                      <span>{player.nickname}</span>
                    </span>

                    <span className="px-2.5 py-0.5 rounded-full bg-white/[0.08] border border-white/15 font-mono text-xs font-extrabold text-white tabular-nums">
                      {myScore ?? '—'} : {oppScore ?? '—'}
                      {myPen !== null && oppPen !== null
                        ? ` (${myPen}:${oppPen} пен.)`
                        : ''}
                    </span>

                    {opponent ? (
                      <Link
                        href={`/players/${encodeURIComponent(opponent.nickname)}`}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-slate-200 hover:text-pitch transition-colors"
                      >
                        <ClubCrest
                          club={opponent.club}
                          nickname={opponent.nickname}
                          badge={opponent.badge}
                          size="sm"
                        />
                        <span>{opponent.nickname}</span>
                      </Link>
                    ) : (
                      <span className="text-xs text-slate-500">
                        Очікується суперник
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 shrink-0">
                {m.status === 'COMPLETED' && (
                  <span className="text-[0.65rem] font-mono text-slate-400 inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-pitch" />
                    <span>AI VAR</span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedMatch(m);
                  }}
                  className="px-3.5 py-1.5 rounded-full bg-white/[0.07] hover:bg-white hover:text-[#09090B] text-xs font-bold text-white inline-flex items-center gap-1.5 transition-colors"
                >
                  <Swords className="w-3 h-3" />
                  <span>Кімната VAR →</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <MatchRoomModal
        match={selectedMatch}
        currentUser={currentUser}
        onClose={() => setSelectedMatch(null)}
      />
    </>
  );
}
