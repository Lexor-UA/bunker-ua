'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Gamepad2,
  Lock,
  Plus,
  Radio,
  Swords,
  Trash2,
  Zap,
} from 'lucide-react';
import type {
  GameMode,
  OpenChallenge,
  PlatformType,
  ReadyPlayerEntry,
  User,
} from '@/lib/types';

interface LiveChallengeBoardProps {
  id?: string;
  initialReadyPlayers: ReadyPlayerEntry[];
  initialChallenges: OpenChallenge[];
  currentUser: User | null;
}

export function LiveChallengeBoard({
  id = 'console-radar',
  initialReadyPlayers,
  initialChallenges,
  currentUser,
}: LiveChallengeBoardProps) {
  const router = useRouter();
  const [readyPlayers, setReadyPlayers] = useState<ReadyPlayerEntry[]>(
    initialReadyPlayers
  );
  const [challenges, setChallenges] = useState<OpenChallenge[]>(
    initialChallenges
  );
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [readyBusy, setReadyBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [newPlatform, setNewPlatform] = useState<PlatformType | 'ANY'>(
    currentUser?.platform ?? 'PS5'
  );
  const [newMode, setNewMode] = useState<GameMode>('ULTIMATE_TEAM');
  const [newNote, setNewNote] = useState('');

  const isMeReady = Boolean(
    currentUser && readyPlayers.some((rp) => rp.userId === currentUser.id)
  );

  function openAuth(tab: 'login' | 'register') {
    window.dispatchEvent(new CustomEvent('bunker:open-auth', { detail: { tab } }));
  }

  async function toggleMyReady() {
    if (!currentUser) {
      openAuth('register');
      return;
    }
    setReadyBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/matchmaking/ready', {
        method: isMeReady ? 'DELETE' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: isMeReady ? undefined : JSON.stringify({ durationMinutes: 60 }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.readyPlayers)) {
        setReadyPlayers(data.readyPlayers);
        router.refresh();
      }
    } finally {
      setReadyBusy(false);
    }
  }

  async function handleCreateChallenge(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser) {
      openAuth('register');
      return;
    }
    setBusyId('create');
    setError(null);
    try {
      const res = await fetch('/api/challenges', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create',
          platform: newPlatform,
          gameMode: newMode,
          eloMin: Math.max(900, currentUser.eloRating - 250),
          eloMax: Math.min(2000, currentUser.eloRating + 350),
          note: newNote.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Не вдалося створити виклик');
        return;
      }
      setChallenges(data.challenges);
      setNewNote('');
      setCreating(false);
    } finally {
      setBusyId(null);
    }
  }

  async function handleAccept(challengeId: string) {
    if (!currentUser) {
      openAuth('login');
      return;
    }
    setBusyId(challengeId);
    setError(null);
    try {
      const res = await fetch('/api/challenges', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'accept', challengeId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Не вдалося прийняти виклик');
        return;
      }
      setChallenges(data.challenges);
    } finally {
      setBusyId(null);
    }
  }

  async function handleCancel(challengeId: string) {
    setBusyId(challengeId);
    setError(null);
    try {
      const res = await fetch('/api/challenges', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'cancel', challengeId }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.challenges)) {
        setChallenges(data.challenges);
      }
    } finally {
      setBusyId(null);
    }
  }

  function copyEaId(id: string, eaId: string) {
    navigator.clipboard?.writeText(eaId).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  }

  return (
    <section
      id={id}
      className="glass-panel rounded-[28px] p-5 sm:p-7 space-y-5 scroll-mt-24 border border-white/15"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-300 font-bold">
            Живий 1v1 Матчмейкінг Арени
          </div>
          <h2 className="font-display text-lg sm:text-2xl font-extrabold text-white mt-0.5 flex items-center gap-2">
            <Swords className="w-5 h-5 text-amber-300" />
            <span>Хто біля консолі та Відкриті виклики 1v1</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1">
            Знайдіть суперника на спаринг або турнірний матч просто зараз — за
            консоллю, режимом та ELO рейтингом.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={readyBusy}
            onClick={toggleMyReady}
            className={`px-3.5 py-2 rounded-full text-xs font-extrabold border inline-flex items-center gap-1.5 transition-all ${
              isMeReady
                ? 'bg-emerald-400/20 border-emerald-400/45 text-emerald-200'
                : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/15 text-white'
            }`}
          >
            <Radio
              className={`w-3.5 h-3.5 ${
                isMeReady ? 'text-emerald-400 animate-pulse' : 'text-slate-300'
              }`}
            />
            <span>
              {isMeReady ? 'Статус: Біля консолі' : 'Увімкнути «Я біля консолі»'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!currentUser) {
                openAuth('register');
              } else {
                setCreating((v) => !v);
              }
            }}
            className="px-4 py-2 rounded-full bg-gradient-to-r from-[#FDE68A] via-[#F5C451] to-[#D97706] text-[#05070E] text-xs font-extrabold inline-flex items-center gap-1.5 hover:brightness-110 transition-all shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Кинути виклик 1v1</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Challenge Creator Form */}
      {creating && currentUser && (
        <form
          onSubmit={handleCreateChallenge}
          className="p-4 rounded-2xl bg-[#090E1C] border border-amber-400/30 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-amber-200">
              Новий відкритий виклик 1v1 від {currentUser.nickname} (ELO{' '}
              {currentUser.eloRating})
            </span>
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="text-xs text-slate-400 hover:text-white"
            >
              Скасувати
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <select
              value={newPlatform}
              onChange={(e) =>
                setNewPlatform(e.target.value as PlatformType | 'ANY')
              }
              className="px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
            >
              <option value="PS5">PS5</option>
              <option value="PC">PC</option>
              <option value="XBOX">XBOX</option>
              <option value="ANY">Cross-Play (Будь-яка)</option>
            </select>
            <select
              value={newMode}
              onChange={(e) => setNewMode(e.target.value as GameMode)}
              className="px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
            >
              <option value="ULTIMATE_TEAM">Ultimate Team 1v1</option>
              <option value="KICKOFF_CLUB_DRAFT">Kick-Off 95 OVR</option>
            </select>
            <input
              type="text"
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              placeholder="Коментар (напр. BO1/BO3 зараз)"
              className="px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
            />
          </div>
          <button
            type="submit"
            disabled={busyId === 'create'}
            className="px-5 py-2 rounded-full bg-emerald-400 text-[#05070E] text-xs font-extrabold hover:brightness-110 transition-all"
          >
            {busyId === 'create'
              ? 'Публікація...'
              : 'Опублікувати виклик на 3 години'}
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Online Players Ready Radar */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between text-xs font-extrabold text-slate-200">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Біля консолі ({readyPlayers.length})</span>
            </span>
            <span className="text-[11px] font-mono text-slate-400">
              LIVE 60 хв
            </span>
          </div>

          {readyPlayers.length === 0 ? (
            <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/10 text-xs text-slate-400 text-center">
              Зараз ніхто не ввімкнув радар. Увімкніть свій статус «Біля
              консолі» першим!
            </div>
          ) : (
            <div className="space-y-2.5">
              {readyPlayers.map((rp) => (
                <div
                  key={rp.userId}
                  className="p-3.5 rounded-2xl bg-[#0A0F1D]/90 border border-emerald-400/25 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Link
                        href={`/players/${encodeURIComponent(rp.nickname)}`}
                        className="text-sm font-extrabold text-white hover:text-amber-300 transition-colors truncate"
                      >
                        {rp.nickname}
                      </Link>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-white/10 text-slate-200">
                        {rp.platform} • {rp.eloRating}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-300 mt-1 truncate">
                      {rp.note || 'Готовий до швидкого матчу 1v1'}
                    </div>
                    {rp.liveMatchLabel && (
                      <div className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/35 text-[10px] font-bold text-amber-200">
                        {rp.liveMatchLabel}
                      </div>
                    )}
                  </div>

                  <div className="shrink-0 flex flex-col items-end gap-1.5">
                    {currentUser ? (
                      <a
                        href={`https://t.me/${rp.telegram.replace(/^@/, '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-full bg-emerald-400/20 hover:bg-emerald-400/30 border border-emerald-400/40 text-[11px] font-extrabold text-emerald-200 inline-flex items-center gap-1"
                      >
                        <span>Написати</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openAuth('login')}
                        className="px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-[11px] font-bold text-slate-200 inline-flex items-center gap-1"
                      >
                        <Lock className="w-3 h-3 text-amber-300" />
                        <span>Виклик</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Open 1v1 Challenges Feed */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between text-xs font-extrabold text-slate-200">
            <span className="inline-flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-amber-300" />
              <span>Відкриті дуелі & спаринги 1v1 ({challenges.length})</span>
            </span>
            <span className="text-[11px] font-mono text-slate-400">
              Cross-Play Ready
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {challenges.map((ch) => {
              const creator = ch.challenger;
              const isMine = currentUser?.id === ch.challengerId;
              const isAccepted = ch.status === 'ACCEPTED';
              const isAcceptedByMe =
                isAccepted &&
                currentUser &&
                (ch.acceptedById === currentUser.id || isMine);

              return (
                <div
                  key={ch.id}
                  className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 ${
                    isAccepted
                      ? 'bg-emerald-400/10 border-emerald-400/35'
                      : 'bg-[#090D18] border-white/10 hover:border-amber-400/35 transition-colors'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        href={
                          creator
                            ? `/players/${encodeURIComponent(creator.nickname)}`
                            : '/leaderboard'
                        }
                        className="text-sm font-extrabold text-white hover:text-amber-300 truncate"
                      >
                        {creator?.nickname || 'Гравець БУНКЕР'}
                      </Link>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-sky-400/15 border border-sky-400/30 text-sky-200 shrink-0">
                        {ch.platform === 'ANY' ? 'CROSS-PLAY' : ch.platform}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                      <span className="px-2 py-0.5 rounded-full bg-white/[0.06] text-amber-200 border border-white/10">
                        {ch.gameMode === 'ULTIMATE_TEAM'
                          ? 'Ultimate Team 1v1'
                          : 'Kick-Off 95 OVR'}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-white/[0.06] text-slate-300 border border-white/10">
                        ELO {creator?.eloRating ?? 1200}
                      </span>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed line-clamp-2">
                      {ch.note}
                    </p>
                  </div>

                  {isAccepted ? (
                    <div className="pt-2 border-t border-white/10 space-y-2">
                      <div className="text-[11px] font-bold text-emerald-300 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Прийнято: {ch.acceptedBy?.nickname || 'Суперник'}
                        </span>
                      </div>
                      {isAcceptedByMe && creator && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => copyEaId(ch.id, creator.eaId)}
                            className="flex-1 px-2.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-[10px] font-mono font-bold text-white inline-flex items-center justify-center gap-1"
                          >
                            <Copy className="w-3 h-3" />
                            <span>
                              {copiedId === ch.id ? 'Скопійовано!' : creator.eaId}
                            </span>
                          </button>
                          <a
                            href={`https://t.me/${creator.telegram.replace(/^@/, '')}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-full bg-emerald-400 text-[#05070E] text-[10px] font-extrabold"
                          >
                            Telegram →
                          </a>
                        </div>
                      )}
                    </div>
                  ) : isMine ? (
                    <button
                      type="button"
                      disabled={busyId === ch.id}
                      onClick={() => handleCancel(ch.id)}
                      className="w-full py-2 rounded-full bg-white/[0.06] hover:bg-rose-500/20 border border-white/15 text-xs font-bold text-slate-200 inline-flex items-center justify-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-rose-300" />
                      <span>Скасувати мій виклик</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === ch.id}
                      onClick={() => handleAccept(ch.id)}
                      className="w-full py-2 rounded-full bg-white hover:bg-amber-300 text-[#05070E] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Gamepad2 className="w-3.5 h-3.5" />
                      <span>
                        {busyId === ch.id
                          ? 'З’єднання...'
                          : currentUser
                            ? 'Прийняти виклик 1v1'
                            : 'Увійти та прийняти 1v1'}
                      </span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
