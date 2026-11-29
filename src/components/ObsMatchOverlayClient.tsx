'use client';

import React, { useCallback, useState } from 'react';
import { useRealtimeEvents } from '@/hooks/useRealtimeEvents';
import type { JarState, Match } from '@/lib/types';
import { PlayerAvatar } from './PlayerAvatar';
import { UaFlag } from './UaFlag';

interface ObsMatchOverlayClientProps {
  initialMatch: Match & { tournamentSlug: string; tournamentTitle: string };
  initialJar: JarState;
}

export function ObsMatchOverlayClient({
  initialMatch,
  initialJar,
}: ObsMatchOverlayClientProps) {
  const [match, setMatch] = useState(initialMatch);
  const [jar, setJar] = useState(initialJar);

  const refreshData = useCallback(async () => {
    try {
      const [mRes, jRes] = await Promise.all([
        fetch(`/api/matches/${initialMatch.id}`, { cache: 'no-store' }),
        fetch('/api/charity/jar', { cache: 'no-store' }),
      ]);
      if (mRes.ok) {
        const mJson = await mRes.json();
        if (mJson.match) setMatch(mJson.match);
      }
      if (jRes.ok) {
        const jJson = await jRes.json();
        if (jJson.jar) setJar(jJson.jar);
      }
    } catch {
      // ignore transient network glitches during live stream
    }
  }, [initialMatch.id]);

  useRealtimeEvents(() => {
    void refreshData();
  });

  const p1 = match.player1;
  const p2 = match.player2;
  const maxWins =
    match.seriesFormat === 'BO5' ? 3 : match.seriesFormat === 'BO3' ? 2 : 0;

  return (
    <div className="w-screen h-screen bg-transparent relative overflow-hidden p-8 flex flex-col justify-between pointer-events-none select-none font-sans">
      {/* TOP BROADCAST SCOREBUG (BUNKER TV 1v1) */}
      <div className="flex items-start justify-between gap-6">
        <div className="flex items-center rounded-2xl overflow-hidden border border-amber-400/45 bg-[#050811]/92 shadow-[0_18px_45px_rgba(0,0,0,0.75)] backdrop-blur-xl">
          {/* Brand Crest Block */}
          <div className="px-4 py-2.5 bg-gradient-to-br from-amber-400/25 to-black/60 border-r border-white/10 flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/bunker-fc-crest.png"
              alt="BUNKER FC"
              className="w-9 h-9 object-contain"
            />
            <div>
              <div className="text-[10px] font-mono font-extrabold uppercase tracking-widest text-amber-300">
                BUNKER 1v1 LIVE
              </div>
              <div className="text-xs font-bold text-white truncate max-w-[180px]">
                {match.playoffRound || `Тур ${match.roundNumber}`} •{' '}
                {match.seriesFormat}
              </div>
            </div>
          </div>

          {/* Player 1 */}
          <div className="px-4 py-2 flex items-center gap-3 min-w-[210px]">
            <PlayerAvatar
              nickname={p1?.nickname || 'P1'}
              badge={p1?.badge}
              eloRating={p1?.eloRating}
              size="sm"
            />
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-white truncate">
                {p1?.nickname || 'TBA'}
              </div>
              <div className="text-[10px] font-mono text-slate-400">
                ELO {p1?.eloRating ?? 1200} • {p1?.platform || 'PS5'}
              </div>
            </div>
          </div>

          {/* Center Score Pill */}
          <div className="px-5 py-2 bg-gradient-to-b from-[#131B34] to-[#080C18] border-x border-white/15 flex flex-col items-center justify-center">
            <div className="font-display text-2xl font-black text-white tabular-nums tracking-tight">
              {match.score1 ?? 0}{' '}
              <span className="text-amber-400 mx-0.5">:</span>{' '}
              {match.score2 ?? 0}
            </div>
            {maxWins > 0 && (
              <div className="flex items-center gap-2 mt-0.5">
                <div className="flex gap-1">
                  {Array.from({ length: maxWins }).map((_, i) => (
                    <span
                      key={i}
                      className={`w-2 h-2 rounded-full ${
                        (match.score1 ?? 0) > i
                          ? 'bg-amber-400'
                          : 'bg-white/20'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-[9px] font-mono text-slate-400">
                  {match.seriesFormat}
                </span>
                <div className="flex gap-1">
                  {Array.from({ length: maxWins }).map((_, i) => (
                    <span
                      key={i}
                      className={`w-2 h-2 rounded-full ${
                        (match.score2 ?? 0) > i
                          ? 'bg-emerald-400'
                          : 'bg-white/20'
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Player 2 */}
          <div className="px-4 py-2 flex items-center justify-end gap-3 min-w-[210px] text-right">
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-white truncate">
                {p2?.nickname || 'TBA'}
              </div>
              <div className="text-[10px] font-mono text-slate-400">
                {p2?.platform || 'PS5'} • ELO {p2?.eloRating ?? 1200}
              </div>
            </div>
            <PlayerAvatar
              nickname={p2?.nickname || 'P2'}
              badge={p2?.badge}
              eloRating={p2?.eloRating}
              size="sm"
            />
          </div>
        </div>

        {/* TOP-RIGHT ZSU MONOBANK LIVE WIDGET */}
        <div className="rounded-2xl border border-emerald-400/40 bg-[#050811]/92 px-5 py-3 shadow-[0_18px_45px_rgba(0,0,0,0.75)] backdrop-blur-xl min-w-[290px]">
          <div className="flex items-center justify-between gap-3 text-xs font-extrabold">
            <span className="inline-flex items-center gap-1.5 text-white">
              <UaFlag className="w-4 h-3" />
              <span>БАНКА ЗСУ • PROJECT UKRAINE</span>
            </span>
            <span className="font-mono text-emerald-400">
              {jar.progressPct}%
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="font-display text-xl font-black text-amber-300 tabular-nums">
              {jar.balanceUah.toLocaleString('uk-UA')} ₴
            </span>
            <span className="text-[11px] font-mono text-slate-400">
              ціль {jar.goalUah.toLocaleString('uk-UA')} ₴
            </span>
          </div>
          <div className="mt-2 h-2 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-400 via-emerald-400 to-amber-300 transition-all duration-700"
              style={{ width: `${Math.max(5, jar.progressPct)}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
