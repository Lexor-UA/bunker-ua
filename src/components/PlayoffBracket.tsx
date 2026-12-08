'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Crown,
  Radio,
  ShieldAlert,
  Sparkles,
  Swords,
  Trophy,
} from 'lucide-react';
import type { Match, MatchPlayerInfo } from '@/lib/types';
import { ClubCrest } from './ClubCrest';

interface PlayoffBracketProps {
  matches: Match[];
  onSelectMatch: (match: Match) => void;
  prizeCurrencyLabel?: string;
  pickemMode?: boolean;
  userPicks?: Record<string, string>;
  onPickWinner?: (matchId: string, winnerUserId: string) => void;
}

function BracketMatchCard({
  match,
  onSelect,
  isFinal = false,
  isThird = false,
  pickemMode = false,
  pickedWinnerId = null,
  onPickWinner,
}: {
  match: Match;
  onSelect: (m: Match) => void;
  isFinal?: boolean;
  isThird?: boolean;
  pickemMode?: boolean;
  pickedWinnerId?: string | null;
  onPickWinner?: (matchId: string, winnerUserId: string) => void;
}) {
  const p1Won = Boolean(match.winnerId && match.winnerId === match.player1Id);
  const p2Won = Boolean(match.winnerId && match.winnerId === match.player2Id);
  const p1Seed = match.player1?.playoffSeedLabel ?? null;
  const p2Seed = match.player2?.playoffSeedLabel ?? null;

  const isBothAssigned = Boolean(match.player1 && match.player2);
  const isLivePlayable = match.status === 'SCHEDULED' && isBothAssigned;

  const tbaTitle = isFinal
    ? 'Переможець 1/2'
    : isThird
      ? 'Суперник із 1/2'
      : 'Очікується';

  const canPick =
    pickemMode && match.status !== 'COMPLETED' && Boolean(onPickWinner);

  return (
    <div
      className={`w-full text-left rounded-[20px] transition-all duration-200 group overflow-hidden relative ${
        isFinal
          ? 'bg-gradient-to-br from-[#141D3B] via-[#0B1228] to-[#1F170D] border border-amber-400/45 hover:border-amber-300 shadow-[0_14px_34px_rgba(0,0,0,0.55)]'
          : isLivePlayable
            ? 'bg-[#071330] border border-sky-400/45 hover:border-sky-300 shadow-[0_12px_28px_rgba(37,99,235,0.2)]'
            : 'bg-[#050B1C]/90 border border-white/[0.09] hover:border-white/25'
      }`}
    >
      {/* Match Header */}
      <button
        type="button"
        onClick={() => onSelect(match)}
        className={`w-full flex items-center justify-between px-3.5 py-2 border-b text-[0.65rem] cursor-pointer ${
          isFinal
            ? 'bg-amber-400/10 border-amber-400/25'
            : isLivePlayable
              ? 'bg-sky-400/10 border-sky-400/25'
              : 'bg-white/[0.02] border-white/[0.06]'
        }`}
      >
        <span className="font-bold text-slate-300 flex items-center gap-1.5">
          {isFinal ? (
            <span className="text-gold font-extrabold inline-flex items-center gap-1">
              <Crown className="w-3.5 h-3.5" />
              <span>Гранд-Фінал</span>
            </span>
          ) : isThird ? (
            <span className="text-amber-200 font-bold">Матч за 3 місце</span>
          ) : (
            <span>Матч #{match.matchOrder}</span>
          )}
          {match.seriesFormat !== 'BO1' && (
            <span className="px-1.5 py-0.5 rounded bg-white/[0.08] font-mono text-[0.58rem] text-amber-200">
              {match.seriesFormat}
            </span>
          )}
        </span>

        {match.status === 'COMPLETED' && (
          <span className="text-emerald-400 inline-flex items-center gap-1 font-mono font-bold text-[0.62rem]">
            <CheckCircle2 className="w-3 h-3" />
            <span>FT</span>
          </span>
        )}
        {match.status === 'DISPUTED' && (
          <span className="text-rose-300 inline-flex items-center gap-1 font-bold text-[0.62rem]">
            <ShieldAlert className="w-3 h-3" /> Спір VAR
          </span>
        )}
        {match.status === 'PENDING_CONFIRM' && (
          <span className="text-amber-300 inline-flex items-center gap-1 font-bold text-[0.62rem]">
            <AlertTriangle className="w-3 h-3" /> Перевірка
          </span>
        )}
        {match.status === 'SCHEDULED' &&
          (isLivePlayable ? (
            <span className="px-2 py-0.5 rounded-full bg-[#FF5C39] text-white inline-flex items-center gap-1 font-extrabold text-[0.58rem] uppercase">
              <Radio className="w-2.5 h-2.5 animate-pulse" />
              <span>LIVE</span>
            </span>
          ) : (
            <span className="text-slate-400 text-[0.62rem]">Очікується</span>
          ))}
      </button>

      {/* Player 1 Row */}
      <button
        type="button"
        onClick={() => {
          if (canPick && match.player1Id && onPickWinner) {
            onPickWinner(match.id, match.player1Id);
          } else {
            onSelect(match);
          }
        }}
        className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-white/[0.05] text-left cursor-pointer transition-colors ${
          pickedWinnerId && pickedWinnerId === match.player1Id
            ? 'bg-amber-400/15'
            : p1Won
              ? 'bg-white/[0.04]'
              : 'hover:bg-white/[0.03]'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <ClubCrest
            club={match.player1?.club}
            nickname={match.player1?.nickname}
            seedBadge={p1Seed}
            badge={match.player1?.badge}
            size="sm"
          />
          <span
            className={`text-xs font-bold truncate flex items-center gap-1.5 ${
              p1Won
                ? 'text-white'
                : match.player1
                  ? 'text-slate-200'
                  : 'text-slate-500'
            }`}
          >
            <span>{match.player1 ? match.player1.nickname : tbaTitle}</span>
            {match.player1?.isReadyNow && match.status !== 'COMPLETED' && (
              <span
                className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399] shrink-0"
                title="Гравець зараз біля консолі!"
              />
            )}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums">
          {pickedWinnerId && pickedWinnerId === match.player1Id && (
            <span className="px-1.5 py-0.5 rounded-full bg-amber-400/25 border border-amber-400/50 text-[0.58rem] font-extrabold text-amber-200 inline-flex items-center gap-0.5">
              <Sparkles className="w-2.5 h-2.5" /> Pick
            </span>
          )}
          {match.penalties1 !== null && (
            <span className="text-[0.65rem] text-gold font-bold">
              ({match.penalties1})
            </span>
          )}
          <span
            className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-extrabold ${
              p1Won
                ? 'bg-gold text-[#040814]'
                : 'bg-[#040814]/80 text-slate-300 border border-white/10'
            }`}
          >
            {match.score1 !== null ? match.score1 : '—'}
          </span>
        </div>
      </button>

      {/* Player 2 Row */}
      <button
        type="button"
        onClick={() => {
          if (canPick && match.player2Id && onPickWinner) {
            onPickWinner(match.id, match.player2Id);
          } else {
            onSelect(match);
          }
        }}
        className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-left cursor-pointer transition-colors ${
          pickedWinnerId && pickedWinnerId === match.player2Id
            ? 'bg-amber-400/15'
            : p2Won
              ? 'bg-white/[0.04]'
              : 'hover:bg-white/[0.03]'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <ClubCrest
            club={match.player2?.club}
            nickname={match.player2?.nickname}
            seedBadge={p2Seed}
            badge={match.player2?.badge}
            size="sm"
          />
          <span
            className={`text-xs font-bold truncate flex items-center gap-1.5 ${
              p2Won
                ? 'text-white'
                : match.player2
                  ? 'text-slate-200'
                  : 'text-slate-500'
            }`}
          >
            <span>{match.player2 ? match.player2.nickname : tbaTitle}</span>
            {match.player2?.isReadyNow && match.status !== 'COMPLETED' && (
              <span
                className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399] shrink-0"
                title="Гравець зараз біля консолі!"
              />
            )}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums">
          {pickedWinnerId && pickedWinnerId === match.player2Id && (
            <span className="px-1.5 py-0.5 rounded-full bg-amber-400/25 border border-amber-400/50 text-[0.58rem] font-extrabold text-amber-200 inline-flex items-center gap-0.5">
              <Sparkles className="w-2.5 h-2.5" /> Pick
            </span>
          )}
          {match.penalties2 !== null && (
            <span className="text-[0.65rem] text-gold font-bold">
              ({match.penalties2})
            </span>
          )}
          <span
            className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-extrabold ${
              p2Won
                ? 'bg-gold text-[#040814]'
                : 'bg-[#040814]/80 text-slate-300 border border-white/10'
            }`}
          >
            {match.score2 !== null ? match.score2 : '—'}
          </span>
        </div>
      </button>
    </div>
  );
}

export function PlayoffBracket({
  matches,
  onSelectMatch,
  pickemMode = false,
  userPicks = {},
  onPickWinner,
}: PlayoffBracketProps) {
  const rawPlayoffMatches = matches.filter((m) => m.stage === 'PLAYOFF');

  const playoffMatches = useMemo(() => {
    if (!pickemMode) return rawPlayoffMatches;

    // Збираємо мапу гравців та віртуально прокидаємо обраних у Pick'em переможців у наступні раунди!
    const playerMap = new Map<string, MatchPlayerInfo>();
    for (const m of rawPlayoffMatches) {
      if (m.player1) playerMap.set(m.player1.id, m.player1);
      if (m.player2) playerMap.set(m.player2.id, m.player2);
    }

    const cloned = new Map<string, Match>(
      rawPlayoffMatches.map((m) => [m.id, { ...m }])
    );
    const roundRank: Record<string, number> = {
      PLAY_IN: 0,
      R16: 1,
      QF: 2,
      SF: 3,
      THIRD: 4,
      FINAL: 5,
    };
    const ordered = Array.from(cloned.values()).sort(
      (a, b) =>
        (roundRank[a.playoffRound || 'QF'] ?? 9) -
          (roundRank[b.playoffRound || 'QF'] ?? 9) ||
        a.matchOrder - b.matchOrder
    );

    for (const m of ordered) {
      const winnerId =
        m.winnerId ||
        (m.status !== 'COMPLETED' ? userPicks[m.id] || null : null);
      if (!winnerId) continue;

      const winnerObj = playerMap.get(winnerId) ?? null;
      if (m.nextMatchId && m.nextMatchSlot && winnerObj) {
        const target = cloned.get(m.nextMatchId);
        if (target && target.status !== 'COMPLETED') {
          if (m.nextMatchSlot === 1 && !target.player1Id) {
            target.player1Id = winnerObj.id;
            target.player1 = winnerObj;
          } else if (m.nextMatchSlot === 2 && !target.player2Id) {
            target.player2Id = winnerObj.id;
            target.player2 = winnerObj;
          }
        }
      }

      if (m.loserNextMatchId && m.loserNextMatchSlot && m.player1 && m.player2) {
        const loserObj =
          m.player1.id === winnerId
            ? m.player2
            : m.player2.id === winnerId
              ? m.player1
              : null;
        if (loserObj) {
          const target = cloned.get(m.loserNextMatchId);
          if (target && target.status !== 'COMPLETED') {
            if (m.loserNextMatchSlot === 1 && !target.player1Id) {
              target.player1Id = loserObj.id;
              target.player1 = loserObj;
            } else if (m.loserNextMatchSlot === 2 && !target.player2Id) {
              target.player2Id = loserObj.id;
              target.player2 = loserObj;
            }
          }
        }
      }
    }

    return rawPlayoffMatches.map((m) => cloned.get(m.id) ?? m);
  }, [rawPlayoffMatches, pickemMode, userPicks]);

  if (playoffMatches.length === 0) {
    return (
      <div className="glass-panel rounded-[28px] p-10 text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-[#060E24] border border-white/15 flex items-center justify-center mx-auto">
          <Swords className="w-6 h-6 text-gold" />
        </div>
        <h3 className="font-display text-lg font-bold text-white">
          Сітка Плей-офф формується після основного етапу
        </h3>
      </div>
    );
  }

  const r16 = playoffMatches
    .filter((m) => m.playoffRound === 'R16')
    .sort((a, b) => a.matchOrder - b.matchOrder);
  const qf = playoffMatches
    .filter((m) => m.playoffRound === 'QF')
    .sort((a, b) => a.matchOrder - b.matchOrder);
  const sf = playoffMatches
    .filter((m) => m.playoffRound === 'SF')
    .sort((a, b) => a.matchOrder - b.matchOrder);
  const finalMatch = playoffMatches.find((m) => m.playoffRound === 'FINAL');
  const thirdMatch = playoffMatches.find((m) => m.playoffRound === 'THIRD');

  const availableRoundTabs = useMemo(() => {
    const tabs: Array<{ key: 'R16' | 'QF' | 'SF' | 'FINAL' | 'ALL'; label: string }> = [];
    if (r16.length > 0) tabs.push({ key: 'R16', label: '1/8 Фіналу' });
    if (qf.length > 0) tabs.push({ key: 'QF', label: '1/4 Фіналу' });
    if (sf.length > 0) tabs.push({ key: 'SF', label: '1/2 Фіналу' });
    tabs.push({ key: 'FINAL', label: 'Фінал' });
    tabs.push({ key: 'ALL', label: 'Усі раунди' });
    return tabs;
  }, [r16.length, qf.length, sf.length]);

  const defaultMobileRound = useMemo<'R16' | 'QF' | 'SF' | 'FINAL'>(() => {
    const hasActive = (list: Match[]) =>
      list.some((m) => m.status !== 'COMPLETED' && m.player1 && m.player2);
    if (hasActive(r16)) return 'R16';
    if (hasActive(qf)) return 'QF';
    if (hasActive(sf)) return 'SF';
    return 'FINAL';
  }, [r16, qf, sf]);

  const [mobileRound, setMobileRound] = useState<'R16' | 'QF' | 'SF' | 'FINAL' | 'ALL'>(
    defaultMobileRound
  );

  const showCol = (key: 'R16' | 'QF' | 'SF' | 'FINAL') =>
    mobileRound === 'ALL' || mobileRound === key ? '' : 'hidden lg:flex';

  const colsCount =
    (r16.length > 0 ? 1 : 0) +
    (qf.length > 0 ? 1 : 0) +
    (sf.length > 0 ? 1 : 0) +
    1;

  const gridClass =
    colsCount === 4
      ? 'grid-cols-1 lg:grid-cols-4'
      : colsCount === 3
        ? 'grid-cols-1 lg:grid-cols-3'
        : colsCount === 2
          ? 'grid-cols-1 lg:grid-cols-2'
          : 'grid-cols-1 max-w-xl mx-auto';

  return (
    <div className="space-y-4">
      {/* Mobile/Tablet Round Switcher (<1024px) */}
      {colsCount > 1 && (
        <div className="lg:hidden flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1 rounded-full bg-[#060913] border border-white/10">
          {availableRoundTabs.map((rt) => (
            <button
              key={rt.key}
              type="button"
              onClick={() => setMobileRound(rt.key)}
              className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-extrabold transition ${
                mobileRound === rt.key
                  ? 'bg-gradient-to-r from-[#FDE68A] to-[#F5C451] text-[#040814]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {rt.label}
            </button>
          ))}
        </div>
      )}

      <div className={`grid ${gridClass} gap-6 items-stretch`}>
      {r16.length > 0 && (
        <div className={`flex flex-col justify-between gap-4 ${showCol('R16')}`}>
          <div className="px-4 py-2.5 rounded-xl bg-white/[0.03] border border-white/[0.08] text-center">
            <span className="font-display text-xs font-extrabold uppercase tracking-wider text-slate-200">
              1/8 Фіналу
            </span>
          </div>
          <div className="flex-1 flex flex-col justify-around gap-3">
            {r16.map((m) => (
              <BracketMatchCard
                key={m.id}
                match={m}
                onSelect={onSelectMatch}
                pickemMode={pickemMode}
                pickedWinnerId={userPicks[m.id] ?? null}
                onPickWinner={onPickWinner}
              />
            ))}
          </div>
        </div>
      )}

      {qf.length > 0 && (
        <div className={`flex flex-col justify-between gap-4 ${showCol('QF')}`}>
          <div className="px-4 py-2.5 rounded-xl bg-white/[0.03] border border-white/[0.08] text-center">
            <span className="font-display text-xs font-extrabold uppercase tracking-wider text-slate-200">
              1/4 Фіналу
            </span>
          </div>
          <div className="flex-1 flex flex-col justify-around gap-3.5">
            {qf.map((m) => (
              <BracketMatchCard
                key={m.id}
                match={m}
                onSelect={onSelectMatch}
                pickemMode={pickemMode}
                pickedWinnerId={userPicks[m.id] ?? null}
                onPickWinner={onPickWinner}
              />
            ))}
          </div>
        </div>
      )}

      {sf.length > 0 && (
        <div className={`flex flex-col justify-between gap-4 ${showCol('SF')}`}>
          <div className="px-4 py-2.5 rounded-xl bg-white/[0.03] border border-white/[0.08] text-center">
            <span className="font-display text-xs font-extrabold uppercase tracking-wider text-sky-200">
              1/2 Фіналу • Півфінали
            </span>
          </div>
          <div className="flex-1 flex flex-col justify-around gap-6 py-2">
            {sf.map((m) => (
              <BracketMatchCard
                key={m.id}
                match={m}
                onSelect={onSelectMatch}
                pickemMode={pickemMode}
                pickedWinnerId={userPicks[m.id] ?? null}
                onPickWinner={onPickWinner}
              />
            ))}
          </div>
        </div>
      )}

      <div className={`flex flex-col justify-between gap-4 ${showCol('FINAL')}`}>
        <div className="px-4 py-2.5 rounded-xl bg-amber-400/10 border border-amber-400/30 text-center">
          <span className="font-display text-xs font-extrabold uppercase tracking-wider text-gold inline-flex items-center justify-center gap-1.5">
            <Trophy className="w-3.5 h-3.5" />
            <span>Фінальні матчі</span>
          </span>
        </div>

        <div className="flex-1 flex flex-col justify-center gap-6 py-2">
          {finalMatch && (
            <BracketMatchCard
              match={finalMatch}
              onSelect={onSelectMatch}
              isFinal
              pickemMode={pickemMode}
              pickedWinnerId={userPicks[finalMatch.id] ?? null}
              onPickWinner={onPickWinner}
            />
          )}
          {thirdMatch && (
            <BracketMatchCard
              match={thirdMatch}
              onSelect={onSelectMatch}
              isThird
              pickemMode={pickemMode}
              pickedWinnerId={userPicks[thirdMatch.id] ?? null}
              onPickWinner={onPickWinner}
            />
          )}
        </div>
      </div>
      </div>
    </div>
  );
}
