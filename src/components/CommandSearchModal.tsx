'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Bot,
  HeartHandshake,
  Orbit,
  Radio,
  Scale,
  Search,
  Swords,
  Trophy,
  User as UserIcon,
} from 'lucide-react';
import type { ArenaSearchResults } from '@/lib/types';
import { ModalDialog } from './ModalDialog';
import { PlayerAvatar } from './PlayerAvatar';

interface CommandSearchModalProps {
  open: boolean;
  onClose: () => void;
}

export function CommandSearchModal({ open, onClose }: CommandSearchModalProps) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<ArenaSearchResults>({
    players: [],
    tournaments: [],
  });

  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(query.trim())}`,
          { cache: 'no-store' }
        );
        if (res.ok && active) {
          const data = await res.json();
          setResults({
            players: data.players || [],
            tournaments: data.tournaments || [],
          });
        }
      } catch {
        // ignore transient search errors
      } finally {
        if (active) setLoading(false);
      }
    }, 150);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, query]);

  function navigateTo(href: string) {
    onClose();
    router.push(href);
  }

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Швидкий пошук Арени БУНКЕР 1v1"
      subtitle="Гравці за ніком, EA ID або містом • Турніри та швидкі команди (Ctrl+K)"
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-amber-300 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Введіть нікнейм, EA ID, місто або назву кубка..."
            className="w-full pl-11 pr-4 py-3 rounded-2xl bg-[#070B14] border border-amber-400/35 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-300"
          />
        </div>

        {/* Quick 1-Click Actions */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button
            type="button"
            onClick={() => navigateTo('/tma')}
            className="p-2.5 rounded-2xl bg-white/[0.05] hover:bg-white/[0.12] border border-white/10 text-xs font-extrabold text-white flex items-center gap-2 transition"
          >
            <Swords className="w-4 h-4 text-amber-300 shrink-0" />
            <span className="truncate">Пульт &amp; Дуелі</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              window.dispatchEvent(new CustomEvent('bunker:open-autovar-demo'));
            }}
            className="p-2.5 rounded-2xl bg-emerald-400/10 hover:bg-emerald-400/20 border border-emerald-400/30 text-xs font-extrabold text-emerald-200 flex items-center gap-2 transition"
          >
            <Bot className="w-4 h-4 shrink-0" />
            <span className="truncate">AI Auto-VAR</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              window.dispatchEvent(new CustomEvent('bunker:open-jar'));
            }}
            className="p-2.5 rounded-2xl bg-amber-400/10 hover:bg-amber-400/20 border border-amber-400/30 text-xs font-extrabold text-amber-200 flex items-center gap-2 transition"
          >
            <HeartHandshake className="w-4 h-4 shrink-0" />
            <span className="truncate">Банка ЗСУ</span>
          </button>
          <button
            type="button"
            onClick={() => navigateTo('/rules')}
            className="p-2.5 rounded-2xl bg-white/[0.05] hover:bg-white/[0.12] border border-white/10 text-xs font-extrabold text-white flex items-center gap-2 transition"
          >
            <Scale className="w-4 h-4 text-sky-300 shrink-0" />
            <span className="truncate">Регламент 1v1</span>
          </button>
        </div>

        {/* Players Results */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400 font-bold">
            <span className="inline-flex items-center gap-1.5">
              <UserIcon className="w-3.5 h-3.5 text-emerald-300" />
              <span>Гравці 1v1 ({results.players.length})</span>
            </span>
            {loading && <span className="text-amber-300">Пошук...</span>}
          </div>

          {results.players.length === 0 ? (
            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 text-xs text-slate-400 text-center">
              Гравців за цим запитом не знайдено
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
              {results.players.map((p) => (
                <Link
                  key={p.id}
                  href={`/players/${encodeURIComponent(p.nickname)}`}
                  onClick={onClose}
                  className="p-2.5 rounded-2xl bg-[#080C18] hover:bg-white/[0.08] border border-white/10 hover:border-amber-400/40 flex items-center justify-between gap-2.5 transition"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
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
                      <div className="text-xs font-extrabold text-white truncate flex items-center gap-1.5">
                        <span>{p.nickname}</span>
                        {p.isReadyNow && (
                          <Radio className="w-3 h-3 text-emerald-400 animate-pulse shrink-0" />
                        )}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 truncate">
                        {p.platform} • {p.city} • EA: {p.eaId}
                      </div>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-amber-400/15 text-amber-300 font-mono text-[10px] font-black shrink-0">
                    {p.eloRating}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Tournaments Results */}
        {results.tournaments.length > 0 && (
          <div className="space-y-2 pt-1 border-t border-white/10">
            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 font-bold inline-flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-amber-300" />
              <span>Турніри Арени</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {results.tournaments.map((t) => (
                <Link
                  key={t.id}
                  href={`/tournaments/${t.slug}`}
                  onClick={onClose}
                  className="p-3 rounded-2xl bg-[#080C18] hover:bg-white/[0.08] border border-white/10 hover:border-sky-400/40 flex items-center justify-between gap-2 transition"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-white truncate">
                      {t.title}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400">
                      {t.monthLabel} • {t.participantCount ?? 0}/{t.maxPlayers} капсул
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </Link>
              ))}
            </div>
          </div>
        )}

        <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <Orbit className="w-3.5 h-3.5 text-amber-300" />
            <span>BUNKER 1v1 • Швидка навігація</span>
          </span>
          <span className="hidden sm:inline font-mono">
            Esc — закрити • Ctrl+K — відкрити
          </span>
        </div>
      </div>
    </ModalDialog>
  );
}
