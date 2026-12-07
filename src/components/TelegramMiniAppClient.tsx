'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Camera,
  CheckCircle2,
  ExternalLink,
  HeartHandshake,
  Orbit,
  Radio,
  Sparkles,
  Swords,
  Trophy,
} from 'lucide-react';
import { BUNKER_MEDIA } from '@/lib/visual-assets';
import type {
  JarState,
  Match,
  PlatformType,
  ReadyPlayerEntry,
  Tournament,
  User,
} from '@/lib/types';
import { AutoVarDemoModal } from './AutoVarDemoModal';
import { MatchRoomModal } from './MatchRoomModal';
import { PlayerAvatar } from './PlayerAvatar';
import { UaFlag } from './UaFlag';

interface TelegramMiniAppClientProps {
  initialUser: User | null;
  activeMatch: (Match & { tournamentSlug: string; tournamentTitle: string }) | null;
  openTournament: Tournament | null;
  liveTournament: Tournament | null;
  jar: JarState;
  personalizedJarUrl: string;
  initialReadyPlayers: ReadyPlayerEntry[];
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        initData?: string;
        ready?: () => void;
        expand?: () => void;
      };
    };
  }
}

export function TelegramMiniAppClient({
  initialUser,
  activeMatch,
  openTournament,
  liveTournament,
  jar,
  personalizedJarUrl,
  initialReadyPlayers,
}: TelegramMiniAppClientProps) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(initialUser);
  const [readyList, setReadyList] = useState(initialReadyPlayers);
  const [isReady, setIsReady] = useState(Boolean(initialUser?.isReadyNow));
  const [busy, setBusy] = useState(false);
  const [eaId, setEaId] = useState(initialUser?.eaId || '');
  const [platform, setPlatform] = useState<PlatformType>(
    initialUser?.platform || 'PS5'
  );
  const [modalMatch, setModalMatch] = useState<Match | null>(null);
  const [autoVarDemoOpen, setAutoVarDemoOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Auto-authenticate inside Telegram WebApp if initData is present
  useEffect(() => {
    const tg = window.Telegram?.WebApp;
    tg?.ready?.();
    tg?.expand?.();

    if (!user && tg?.initData) {
      fetch('/api/auth/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ initData: tg.initData }),
      })
        .then((r) => r.json())
        .then((data) => {
          if (data.user) {
            setUser(data.user);
            setEaId(data.user.eaId || '');
            setPlatform(data.user.platform || 'PS5');
            router.refresh();
          }
        })
        .catch(() => {});
    }
  }, [user, router]);

  async function handleCompleteOnboarding(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'complete_onboarding',
          eaId,
          platform,
        }),
      });
      const data = await res.json();
      if (res.ok && data.user) {
        setUser(data.user);
        setStatusMsg('БУНКЕР ID активовано!');
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  async function toggleReady() {
    if (!user) {
      window.dispatchEvent(
        new CustomEvent('bunker:open-auth', { detail: { tab: 'register' } })
      );
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/matchmaking/ready', {
        method: isReady ? 'DELETE' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: isReady
          ? undefined
          : JSON.stringify({
              durationMinutes: 60,
              note: 'Готовий до гри 1v1 з мобільного пульта!',
            }),
      });
      const data = await res.json();
      if (res.ok) {
        setIsReady(Boolean(data.isReadyNow));
        if (data.readyPlayers) setReadyList(data.readyPlayers);
      }
    } finally {
      setBusy(false);
    }
  }

  async function quickBookPod() {
    if (!openTournament) return;
    if (!user) {
      window.dispatchEvent(
        new CustomEvent('bunker:open-auth', { detail: { tab: 'register' } })
      );
      return;
    }
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/tournaments/${openTournament.id}/actions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'register' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg(data.error || 'Помилка бронювання капсули');
      } else {
        setStatusMsg(
          `✅ Кібер-капсулу #${data.participant.slotNumber} заброньовано за вами!`
        );
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-xl mx-auto px-4 pt-6 pb-24 space-y-5">
      {/* 1. VISUAL BUNKER COMMAND CARD */}
      <section className="relative rounded-[30px] overflow-hidden border border-amber-400/35 shadow-2xl min-h-[220px] flex flex-col justify-end p-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={BUNKER_MEDIA.heroPoster}
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).src =
              '/images/banner-grand-final.jpg';
          }}
          alt="BUNKER 1v1 Cyber Vault"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#04060D] via-[#04060D]/75 to-black/20" />

        <div className="relative z-10 space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/65 border border-amber-400/40 backdrop-blur-md text-[11px] font-extrabold text-amber-300">
            <UaFlag className="w-3.5 h-2.5" />
            <span>BUNKER POCKET OS • TELEGRAM MINI APP</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-black text-white leading-tight">
            Мобільний пульт Кібер-Бункера 1v1
          </h1>
          <p className="text-xs text-slate-200">
            Миттєвий виклик суперника на консоль, фото-сканер рахунку AI Auto-VAR
            та жива Банка ЗСУ.
          </p>
        </div>
      </section>

      {statusMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-400/15 border border-emerald-400/40 text-xs font-bold text-emerald-200">
          {statusMsg}
        </div>
      )}

      {/* 2. FAST 2-FIELD ONBOARDING IF NEEDED */}
      {user && !user.onboardingDone && (
        <form
          onSubmit={handleCompleteOnboarding}
          className="glass-panel rounded-[26px] p-5 border border-amber-400/40 space-y-3"
        >
          <div className="text-sm font-extrabold text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-300" />
            <span>Завершіть налаштування за 5 секунд</span>
          </div>
          <input
            type="text"
            required
            value={eaId}
            onChange={(e) => setEaId(e.target.value)}
            placeholder="Ваш EA ID / PSN ID"
            className="w-full px-4 py-2.5 rounded-2xl bg-[#070A14] border border-white/15 text-sm text-white"
          />
          <div className="grid grid-cols-3 gap-2">
            {(['PS5', 'PC', 'XBOX'] as const).map((pl) => (
              <button
                key={pl}
                type="button"
                onClick={() => setPlatform(pl)}
                className={`py-2 rounded-xl text-xs font-extrabold border ${
                  platform === pl
                    ? 'bg-amber-400 text-[#050811] border-amber-300'
                    : 'bg-white/5 text-slate-300 border-white/10'
                }`}
              >
                {pl}
              </button>
            ))}
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 rounded-full bg-white text-[#050811] text-xs font-extrabold"
          >
            Зберегти ігровий профіль
          </button>
        </form>
      )}

      {/* 3. ACTIVE MATCH & AI AUTO-VAR QUICK LAUNCH */}
      {activeMatch ? (
        <div className="rounded-[26px] p-5 bg-gradient-to-br from-[#101C3B] to-[#070B16] border border-sky-400/40 space-y-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-extrabold text-sky-300 inline-flex items-center gap-1.5">
              <Swords className="w-4 h-4" />
              <span>Ваш поточний матч у Бункері</span>
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-[#FF5C39] text-white text-[10px] font-extrabold">
              LIVE
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <PlayerAvatar
                nickname={activeMatch.player1?.nickname || 'P1'}
                badge={activeMatch.player1?.badge}
                size="md"
              />
              <span className="font-bold text-sm text-white truncate">
                {activeMatch.player1?.nickname}
              </span>
            </div>
            <span className="font-mono text-lg font-black text-amber-300">
              VS
            </span>
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="font-bold text-sm text-white truncate">
                {activeMatch.player2?.nickname}
              </span>
              <PlayerAvatar
                nickname={activeMatch.player2?.nickname || 'P2'}
                badge={activeMatch.player2?.badge}
                size="md"
              />
            </div>
          </div>
          <button
            type="button"
            onClick={() => setModalMatch(activeMatch)}
            className="w-full py-3 rounded-full bg-gradient-to-r from-[#FDE68A] via-[#F5C451] to-[#D97706] text-[#050811] text-xs font-extrabold inline-flex items-center justify-center gap-2"
          >
            <Camera className="w-4 h-4" />
            <span>Сканувати рахунок через AI Auto-VAR</span>
          </button>
        </div>
      ) : (
        openTournament && (
          <div className="rounded-[26px] p-5 bg-[#090E1D] border border-amber-400/35 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-amber-300 inline-flex items-center gap-1.5">
                <Trophy className="w-4 h-4" />
                <span>Відкритий набір у Бункер</span>
              </span>
              <span className="font-mono text-xs text-white font-bold">
                {openTournament.participantCount ?? 0} /{' '}
                {openTournament.maxPlayers} капсул
              </span>
            </div>
            <div className="font-display text-lg font-extrabold text-white">
              {openTournament.title}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={quickBookPod}
                className="py-3 px-4 rounded-full bg-gradient-to-r from-[#FDE68A] via-[#F5C451] to-[#D97706] text-[#050811] text-xs font-extrabold"
              >
                Зайняти капсулу
              </button>
              <button
                type="button"
                onClick={() => setAutoVarDemoOpen(true)}
                className="py-3 px-4 rounded-full bg-emerald-400/20 hover:bg-emerald-400/30 border border-emerald-400/40 text-xs font-extrabold text-emerald-200 inline-flex items-center justify-center gap-1.5"
              >
                <Camera className="w-4 h-4 shrink-0" />
                <span>AI Auto-VAR Демо</span>
              </button>
              <Link
                href="/"
                className="py-3 px-4 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-extrabold text-white inline-flex items-center justify-center gap-1.5"
              >
                <Orbit className="w-4 h-4 text-amber-300" />
                <span>Обрати в 3D</span>
              </Link>
            </div>
          </div>
        )
      )}

      {/* 4. LIVE READY RADAR ("🟢 Я біля консолі ЗАРАЗ") */}
      <section className="glass-panel rounded-[26px] p-5 border border-white/10 space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-extrabold text-white flex items-center gap-1.5">
              <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
              <span>Радар Бункера: хто біля консолі</span>
            </div>
            <p className="text-[11px] text-slate-400">
              Суперники по групі/Swiss миттєво отримають Telegram-пуш
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={toggleReady}
            className={`px-4 py-2 rounded-full text-xs font-extrabold transition-all shrink-0 ${
              isReady
                ? 'bg-emerald-400 text-[#050811] shadow-[0_0_20px_rgba(16,185,129,0.4)]'
                : 'bg-white/10 text-white border border-white/15'
            }`}
          >
            {isReady ? '🟢 Я онлайн' : 'Увімкнути 🟢'}
          </button>
        </div>

        <div className="space-y-2">
          {readyList.length === 0 ? (
            <div className="text-xs text-slate-400 py-2">
              Натисніть «Увімкнути 🟢», щоб першим запалити сигнал готовності!
            </div>
          ) : (
            readyList.map((rp) => (
              <div
                key={rp.userId}
                className="px-3.5 py-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <PlayerAvatar
                    nickname={rp.nickname}
                    badge={rp.badge}
                    eloRating={rp.eloRating}
                    isReadyNow
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-white truncate">
                      {rp.nickname}{' '}
                      <span className="font-mono text-[10px] text-amber-300">
                        ({rp.platform})
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {rp.note || `EA ID: ${rp.eaId}`}
                    </div>
                  </div>
                </div>
                <a
                  href={`https://t.me/${rp.telegram.replace(/^@/, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-full bg-emerald-400/15 border border-emerald-400/35 text-[11px] font-extrabold text-emerald-300 shrink-0"
                >
                  Виклик
                </a>
              </div>
            ))
          )}
        </div>
      </section>

      {/* 5. PERSONALIZED MONOBANK ZSU JAR CARD */}
      <section className="relative rounded-[26px] overflow-hidden border border-emerald-400/35 p-5 space-y-3.5 bg-[#07111A]">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-300">
            <HeartHandshake className="w-4 h-4" />
            <span>Жива Банка ЗСУ • Project Ukraine</span>
          </span>
          <span className="font-mono text-xs font-bold text-amber-300">
            {jar.balanceUah.toLocaleString('uk-UA')} /{' '}
            {jar.goalUah.toLocaleString('uk-UA')} ₴
          </span>
        </div>

        <div className="h-2.5 rounded-full bg-black/60 overflow-hidden border border-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-400 via-emerald-400 to-amber-300"
            style={{ width: `${Math.max(6, jar.progressPct)}%` }}
          />
        </div>

        <p className="text-[11px] text-slate-300 leading-relaxed">
          Посилання нижче автоматично підставляє ваш ігровий нікнейм у коментар
          до платежу для автоматичної видачі шеврону{' '}
          <strong className="text-emerald-300">МЕЦЕНАТ ЗСУ</strong>:
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <a
            href={personalizedJarUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="py-3 px-4 rounded-full bg-gradient-to-r from-emerald-400 to-teal-300 text-[#04100C] text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Задонатити на ЗСУ</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          {liveTournament && (
            <Link
              href={`/tournaments/${liveTournament.slug}`}
              className="py-3 px-4 rounded-full bg-white/10 border border-white/15 text-xs font-extrabold text-white inline-flex items-center justify-center gap-1.5"
            >
              <span>Сітка LIVE Турніру</span>
            </Link>
          )}
        </div>
      </section>

      <MatchRoomModal
        match={modalMatch}
        currentUser={user}
        onClose={() => setModalMatch(null)}
      />

      <AutoVarDemoModal
        open={autoVarDemoOpen}
        onClose={() => setAutoVarDemoOpen(false)}
      />
    </div>
  );
}
