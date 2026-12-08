'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Camera,
  CheckCircle2,
  Copy,
  ExternalLink,
  Gamepad2,
  Lock,
  Plus,
  Radio,
  Swords,
  Trash2,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { useRealtimeEvents } from '@/hooks/useRealtimeEvents';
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

async function compressDuelPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Не вдалося прочитати фото'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Некоректний файл зображення'));
      img.onload = () => {
        const maxWidth = 1280;
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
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

  // Filters
  const [platformFilter, setPlatformFilter] = useState<'ALL' | PlatformType | 'ANY'>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'RANKED' | 'FRIENDLY'>('ALL');

  // Create form state
  const [newPlatform, setNewPlatform] = useState<PlatformType | 'ANY'>(
    currentUser?.platform ?? 'PS5'
  );
  const [newMode, setNewMode] = useState<GameMode>('ULTIMATE_TEAM');
  const [newRanked, setNewRanked] = useState<boolean>(true);
  const [newSeries, setNewSeries] = useState<'BO1' | 'BO3'>('BO1');
  const [targetOpponent, setTargetOpponent] = useState<{
    userId: string;
    nickname: string;
  } | null>(null);
  const [newNote, setNewNote] = useState('');

  // Inline Duel Score state
  const [scoreInputs, setScoreInputs] = useState<
    Record<string, { s1: string; s2: string; proofUrl?: string | null; scanning?: boolean }>
  >({});

  const refreshBoard = useCallback(async () => {
    try {
      const [rRes, cRes] = await Promise.all([
        fetch('/api/matchmaking/ready', { cache: 'no-store' }),
        fetch('/api/challenges', { cache: 'no-store' }),
      ]);
      if (rRes.ok) {
        const rData = await rRes.json();
        if (Array.isArray(rData.readyPlayers)) setReadyPlayers(rData.readyPlayers);
      }
      if (cRes.ok) {
        const cData = await cRes.json();
        if (Array.isArray(cData.challenges)) setChallenges(cData.challenges);
      }
    } catch {
      // ignore transient network errors
    }
  }, []);

  useRealtimeEvents(() => {
    void refreshBoard();
  }, ['ready:update', 'tournament:update']);

  useEffect(() => {
    const onReadyChanged = () => {
      void refreshBoard();
    };
    window.addEventListener('bunker:ready-changed', onReadyChanged);
    return () => window.removeEventListener('bunker:ready-changed', onReadyChanged);
  }, [refreshBoard]);

  const isMeReady = Boolean(
    currentUser && readyPlayers.some((rp) => rp.userId === currentUser.id)
  );

  const filteredChallenges = useMemo(() => {
    return challenges.filter((ch) => {
      if (platformFilter !== 'ALL' && ch.platform !== platformFilter) {
        return false;
      }
      if (typeFilter === 'RANKED' && !ch.isRanked) return false;
      if (typeFilter === 'FRIENDLY' && ch.isRanked) return false;
      return true;
    });
  }, [challenges, platformFilter, typeFilter]);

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
        window.dispatchEvent(
          new CustomEvent('bunker:ready-changed', {
            detail: { isReady: !isMeReady },
          })
        );
        router.refresh();
      }
    } finally {
      setReadyBusy(false);
    }
  }

  function startDirectChallenge(rp: ReadyPlayerEntry) {
    if (!currentUser) {
      openAuth('register');
      return;
    }
    if (rp.userId === currentUser.id) return;
    setTargetOpponent({ userId: rp.userId, nickname: rp.nickname });
    setNewPlatform(rp.platform === currentUser.platform ? rp.platform : 'ANY');
    setCreating(true);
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
          isRanked: newRanked,
          seriesFormat: newSeries,
          targetOpponentId: targetOpponent?.userId ?? null,
          eloMin: Math.max(900, currentUser.eloRating - 250),
          eloMax: Math.min(2100, currentUser.eloRating + 350),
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
      setTargetOpponent(null);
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

  async function handleDuelAiScan(
    challengeId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setScoreInputs((prev) => ({
      ...prev,
      [challengeId]: {
        ...prev[challengeId],
        s1: prev[challengeId]?.s1 ?? '0',
        s2: prev[challengeId]?.s2 ?? '0',
        scanning: true,
      },
    }));
    try {
      const dataUrl = await compressDuelPhoto(file);
      const res = await fetch('/api/ai/scan-proof', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageDataUrl: dataUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Помилка AI Auto-VAR сканування');
        return;
      }
      const scan = data.scan;
      setScoreInputs((prev) => ({
        ...prev,
        [challengeId]: {
          s1: String(scan?.score1 ?? 0),
          s2: String(scan?.score2 ?? 0),
          proofUrl: data.proofImageUrl || dataUrl,
          scanning: false,
        },
      }));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Помилка завантаження скріншоту'
      );
      setScoreInputs((prev) => ({
        ...prev,
        [challengeId]: {
          ...prev[challengeId],
          s1: prev[challengeId]?.s1 ?? '0',
          s2: prev[challengeId]?.s2 ?? '0',
          scanning: false,
        },
      }));
    }
  }

  async function handleSubmitDuelScore(challengeId: string) {
    const entry = scoreInputs[challengeId] || { s1: '0', s2: '0' };
    setBusyId(challengeId);
    setError(null);
    try {
      const res = await fetch('/api/challenges', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'submit_score',
          challengeId,
          score1: Number(entry.s1),
          score2: Number(entry.s2),
          proofImageUrl: entry.proofUrl || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Помилка подачі рахунку');
        return;
      }
      setChallenges(data.challenges);
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmDuelScore(challengeId: string) {
    setBusyId(challengeId);
    setError(null);
    try {
      const res = await fetch('/api/challenges', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'confirm_score', challengeId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Помилка підтвердження');
        return;
      }
      setChallenges(data.challenges);
      router.refresh();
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

  function copyEaId(idVal: string, eaId: string) {
    navigator.clipboard?.writeText(eaId).catch(() => {});
    setCopiedId(idVal);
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
            Живий 1v1 Матчмейкінг Арени • ELO Ladder &amp; Спаринги
          </div>
          <h2 className="font-display text-lg sm:text-2xl font-extrabold text-white mt-0.5 flex items-center gap-2">
            <Swords className="w-5 h-5 text-amber-300" />
            <span>Хто біля консолі та Швидкі Дуелі 1v1</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1">
            Зіграйте рейтингову дуель 1v1 на ELO або швидкий спаринг прямо зараз
            з AI Auto-VAR підтвердженням рахунку.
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
                setTargetOpponent(null);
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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-amber-200">
              {targetOpponent
                ? `Прямий виклик 1v1 для ${targetOpponent.nickname}`
                : `Новий відкритий виклик 1v1 від ${currentUser.nickname} (ELO ${currentUser.eloRating})`}
            </span>
            <button
              type="button"
              onClick={() => {
                setCreating(false);
                setTargetOpponent(null);
              }}
              className="text-xs text-slate-400 hover:text-white inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              <span>Скасувати</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full bg-black/50 p-1 border border-white/10">
              <button
                type="button"
                onClick={() => setNewRanked(true)}
                className={`px-3 py-1 rounded-full text-[11px] font-extrabold transition ${
                  newRanked
                    ? 'bg-amber-400 text-[#05070E]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                ⚡ Рейтинг ELO (±16)
              </button>
              <button
                type="button"
                onClick={() => setNewRanked(false)}
                className={`px-3 py-1 rounded-full text-[11px] font-extrabold transition ${
                  !newRanked
                    ? 'bg-emerald-400 text-[#05070E]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                🤝 Спаринг
              </button>
            </div>

            <div className="inline-flex rounded-full bg-black/50 p-1 border border-white/10">
              {(['BO1', 'BO3'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setNewSeries(fmt)}
                  className={`px-3 py-1 rounded-full text-[11px] font-mono font-extrabold transition ${
                    newSeries === fmt
                      ? 'bg-white text-[#05070E]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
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
              placeholder="Коментар (напр. готовий зараз)"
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
              : targetOpponent
                ? `Надіслати виклик ${targetOpponent.nickname}`
                : 'Опублікувати виклик 1v1'}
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
              {readyPlayers.map((rp) => {
                const isSelf = currentUser?.id === rp.userId;
                return (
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
                        <div className="flex items-center gap-1.5">
                          {!isSelf && (
                            <button
                              type="button"
                              onClick={() => startDirectChallenge(rp)}
                              className="px-2.5 py-1.5 rounded-full bg-amber-400 hover:brightness-110 text-[11px] font-black text-[#05070E] inline-flex items-center gap-1"
                            >
                              <Swords className="w-3 h-3" />
                              <span>Виклик</span>
                            </button>
                          )}
                          <a
                            href={`https://t.me/${rp.telegram.replace(/^@/, '')}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={`Написати ${rp.telegram}`}
                            className="p-1.5 rounded-full bg-emerald-400/20 hover:bg-emerald-400/30 border border-emerald-400/40 text-emerald-200"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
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
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Open & Active 1v1 Duels Feed */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-slate-200">
            <span className="inline-flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-amber-300" />
              <span>Стрічка 1v1 дуелей ({filteredChallenges.length})</span>
            </span>

            {/* Compact Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex rounded-full bg-[#060913] p-0.5 border border-white/10">
                {(
                  [
                    ['ALL', 'Усі'],
                    ['RANKED', '⚡ ELO'],
                    ['FRIENDLY', '🤝 Спаринг'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setTypeFilter(k)}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold transition ${
                      typeFilter === k
                        ? 'bg-amber-400 text-[#05070E]'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              <div className="inline-flex rounded-full bg-[#060913] p-0.5 border border-white/10">
                {(['ALL', 'PS5', 'PC', 'ANY'] as const).map((pf) => (
                  <button
                    key={pf}
                    type="button"
                    onClick={() => setPlatformFilter(pf)}
                    className={`px-2 py-1 rounded-full text-[10px] font-mono font-bold transition ${
                      platformFilter === pf
                        ? 'bg-white text-[#05070E]'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {pf === 'ALL' ? 'Усі' : pf === 'ANY' ? 'CROSS' : pf}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filteredChallenges.map((ch) => {
              const creator = ch.challenger;
              const isMine = currentUser?.id === ch.challengerId;
              const isOpponent = currentUser?.id === ch.acceptedById;
              const isDuelParticipant = Boolean(currentUser && (isMine || isOpponent));
              const isAccepted = ch.status === 'ACCEPTED';
              const isPending = ch.status === 'PENDING_CONFIRM';
              const isCompleted = ch.status === 'COMPLETED';
              const canConfirm =
                isPending &&
                currentUser &&
                isDuelParticipant &&
                ch.submittedById !== currentUser.id;
              const scoreEntry = scoreInputs[ch.id] || { s1: '0', s2: '0' };

              return (
                <div
                  key={ch.id}
                  className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 ${
                    isCompleted
                      ? 'bg-amber-400/[0.06] border-amber-400/30'
                      : isAccepted || isPending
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
                      <div className="flex items-center gap-1 shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9.5px] font-mono font-extrabold border ${
                            ch.isRanked
                              ? 'bg-amber-400/15 border-amber-400/35 text-amber-200'
                              : 'bg-emerald-400/10 border-emerald-400/30 text-emerald-200'
                          }`}
                        >
                          {ch.isRanked ? '⚡ ELO' : 'СПАРИНГ'} • {ch.seriesFormat}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[9.5px] font-mono font-bold bg-sky-400/15 border border-sky-400/30 text-sky-200">
                          {ch.platform === 'ANY' ? 'CROSS' : ch.platform}
                        </span>
                      </div>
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
                      {ch.targetOpponent && (
                        <span className="px-2 py-0.5 rounded-full bg-purple-400/15 text-purple-200 border border-purple-400/30">
                          → {ch.targetOpponent.nickname}
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed line-clamp-2">
                      {ch.note}
                    </p>
                  </div>

                  {isCompleted ? (
                    <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                      <div className="text-xs font-extrabold text-white truncate">
                        {creator?.nickname} vs {ch.acceptedBy?.nickname}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="px-2.5 py-1 rounded-full bg-white/10 font-mono text-xs font-black text-amber-300">
                          {ch.score1}:{ch.score2}
                        </span>
                        {ch.isRanked && ch.eloDelta !== null && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-400/15 text-emerald-300 font-mono text-[10px] font-bold">
                            <Trophy className="w-2.5 h-2.5 inline mr-0.5" />
                            ±{Math.abs(ch.eloDelta)} ELO
                          </span>
                        )}
                      </div>
                    </div>
                  ) : isAccepted || isPending ? (
                    <div className="pt-2 border-t border-white/10 space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-bold text-emerald-300">
                        <span className="inline-flex items-center gap-1.5 truncate">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {isPending
                              ? `Рахунок ${ch.score1}:${ch.score2} очікує підтвердження`
                              : `Суперник: ${ch.acceptedBy?.nickname || 'Гравець'}`}
                          </span>
                        </span>
                      </div>

                      {isDuelParticipant && creator && (
                        <div className="space-y-2">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                copyEaId(
                                  ch.id,
                                  isMine
                                    ? ch.acceptedBy?.eaId || ''
                                    : creator.eaId
                                )
                              }
                              className="flex-1 px-2.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-[10px] font-mono font-bold text-white inline-flex items-center justify-center gap-1 truncate"
                            >
                              <Copy className="w-3 h-3 shrink-0" />
                              <span className="truncate">
                                {copiedId === ch.id
                                  ? 'Скопійовано!'
                                  : isMine
                                    ? ch.acceptedBy?.eaId || 'EA ID'
                                    : creator.eaId}
                              </span>
                            </button>
                            <a
                              href={`https://t.me/${(isMine ? ch.acceptedBy?.telegram || '' : creator.telegram).replace(/^@/, '')}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-1.5 rounded-full bg-emerald-400 text-[#05070E] text-[10px] font-extrabold shrink-0"
                            >
                              TG →
                            </a>
                          </div>

                          {canConfirm ? (
                            <button
                              type="button"
                              disabled={busyId === ch.id}
                              onClick={() => handleConfirmDuelScore(ch.id)}
                              className="w-full py-2 rounded-full bg-emerald-400 text-[#05070E] text-xs font-black hover:brightness-110"
                            >
                              ✅ Підтвердити рахунок {ch.score1}:{ch.score2}
                            </button>
                          ) : isAccepted ? (
                            <div className="p-2.5 rounded-xl bg-black/45 border border-white/10 space-y-2">
                              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5">
                                <input
                                  type="number"
                                  min={0}
                                  max={30}
                                  aria-label={`Голи ${creator.nickname}`}
                                  value={scoreEntry.s1}
                                  onChange={(e) =>
                                    setScoreInputs((prev) => ({
                                      ...prev,
                                      [ch.id]: { ...scoreEntry, s1: e.target.value },
                                    }))
                                  }
                                  className="w-full py-1 rounded-lg bg-[#080C18] border border-white/15 text-center font-mono text-xs font-bold text-white"
                                />
                                <span className="text-xs font-mono text-slate-400">:</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={30}
                                  aria-label={`Голи ${ch.acceptedBy?.nickname || 'Суперник'}`}
                                  value={scoreEntry.s2}
                                  onChange={(e) =>
                                    setScoreInputs((prev) => ({
                                      ...prev,
                                      [ch.id]: { ...scoreEntry, s2: e.target.value },
                                    }))
                                  }
                                  className="w-full py-1 rounded-lg bg-[#080C18] border border-white/15 text-center font-mono text-xs font-bold text-white"
                                />
                              </div>
                              <div className="flex items-center gap-1.5">
                                <label className="px-2.5 py-1.5 rounded-full bg-emerald-400/15 hover:bg-emerald-400/25 border border-emerald-400/35 text-[10px] font-extrabold text-emerald-200 inline-flex items-center gap-1 cursor-pointer shrink-0">
                                  <Camera className="w-3 h-3" />
                                  <span>{scoreEntry.scanning ? 'OCR...' : 'AI Фото'}</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    disabled={Boolean(scoreEntry.scanning)}
                                    onChange={(e) => handleDuelAiScan(ch.id, e)}
                                    className="hidden"
                                  />
                                </label>
                                <button
                                  type="button"
                                  disabled={busyId === ch.id || Boolean(scoreEntry.scanning)}
                                  onClick={() => handleSubmitDuelScore(ch.id)}
                                  className="flex-1 py-1.5 px-3 rounded-full bg-amber-400 text-[#05070E] text-[10px] font-black hover:brightness-110"
                                >
                                  Подати рахунок
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="text-[10px] font-mono text-amber-200 text-center">
                              ⏳ Очікуємо підтвердження суперника
                            </div>
                          )}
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
