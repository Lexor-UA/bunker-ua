'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Award,
  Camera,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  ExternalLink,
  HeartHandshake,
  Orbit,
  Radio,
  Scale,
  Smartphone,
  Sparkles,
  Swords,
  Trophy,
  UserPlus,
} from 'lucide-react';
import { BUNKER_MEDIA } from '@/lib/visual-assets';
import type {
  JarState,
  Match,
  OpenChallenge,
  PlatformType,
  ReadyPlayerEntry,
  Tournament,
  User,
} from '@/lib/types';
import { AutoVarDemoModal } from './AutoVarDemoModal';
import { LiveChallengeBoard } from './LiveChallengeBoard';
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
  initialChallenges?: OpenChallenge[];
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
  initialChallenges = [],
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
  const [copiedUrl, setCopiedUrl] = useState(false);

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
              note: 'Готовий до гри 1v1 з командного пульта!',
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

  function handleCopyTmaUrl() {
    const targetUrl = 'https://www.bunker.co.ua/tma';
    navigator.clipboard?.writeText(targetUrl).catch(() => {});
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 1800);
  }

  const tmaQrUrl =
    'https://quickchart.io/qr?size=180&margin=1&dark=05070c&light=ffffff&text=https%3A%2F%2Fwww.bunker.co.ua%2Ftma';

  return (
    <div className="max-w-xl lg:max-w-[1480px] mx-auto px-4 sm:px-8 lg:px-12 pt-6 lg:pt-10 pb-24 lg:pb-16 space-y-6 lg:space-y-8">
      {/* 1. WIDE RESPONSIVE HERO COMMAND HEADER */}
      <section className="relative rounded-[32px] overflow-hidden border border-amber-400/35 shadow-2xl p-6 sm:p-8 lg:p-10 bg-[#050811]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={BUNKER_MEDIA.heroPoster}
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).src =
              '/images/banner-grand-final.jpg';
          }}
          alt="BUNKER 1v1 Command Center"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#04060D]/95 via-[#04060D]/80 to-[#04060D]/55" />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Left: Title + Primary Actions */}
          <div className="lg:col-span-8 space-y-3.5">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-black/65 border border-amber-400/40 backdrop-blur-md text-[11px] font-extrabold text-amber-300">
              <UaFlag className="w-3.5 h-2.5 shrink-0" />
              <span>BUNKER COMMAND OS • ПК ПАНЕЛЬ &amp; TELEGRAM MINI APP</span>
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-black text-white leading-tight tracking-[-0.025em]">
              Командний пульт{' '}
              <span className="text-amber-300">Кібер-Бункера 1v1</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-200 max-w-2xl leading-relaxed">
              Швидкий центр керування гравця: миттєвий виклик суперника на
              спаринг, фото-сканер рахунку AI Auto-VAR, жива Банка ЗСУ та
              синхронізація зі смартфоном біля консолі.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setAutoVarDemoOpen(true)}
                className="px-4 py-2.5 rounded-full bg-emerald-400 hover:brightness-110 text-[#04100B] text-xs font-extrabold inline-flex items-center gap-1.5 transition shadow-lg"
              >
                <Camera className="w-4 h-4 shrink-0" />
                <span>Сканер AI Auto-VAR (Демо)</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={toggleReady}
                className={`px-4 py-2.5 rounded-full text-xs font-extrabold border inline-flex items-center gap-1.5 transition ${
                  isReady
                    ? 'bg-emerald-400/20 border-emerald-400/45 text-emerald-200 shadow-[0_0_20px_rgba(16,185,129,0.3)]'
                    : 'bg-white/10 hover:bg-white/15 border-white/20 text-white'
                }`}
              >
                <Radio
                  className={`w-3.5 h-3.5 ${
                    isReady ? 'text-emerald-400 animate-pulse' : 'text-slate-300'
                  }`}
                />
                <span>
                  {isReady ? 'Статус: Біля консолі' : 'Увімкнути «Я біля консолі»'}
                </span>
              </button>

              <Link
                href="/"
                className="px-4 py-2.5 rounded-full bg-white/[0.08] hover:bg-white/15 border border-white/15 text-xs font-extrabold text-white inline-flex items-center gap-1.5 transition"
              >
                <Orbit className="w-4 h-4 text-amber-300" />
                <span>Відкрити 3D Бункер</span>
              </Link>
            </div>
          </div>

          {/* Right (Desktop only): Phone Sync QR Card */}
          <div className="hidden lg:flex lg:col-span-4 rounded-3xl border border-white/15 bg-[#060B16]/90 backdrop-blur-xl p-5 items-center gap-4 shadow-2xl">
            <div className="rounded-2xl bg-white p-2 shrink-0 shadow-lg">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={tmaQrUrl}
                alt="QR код мобільного пульта BUNKER"
                width={108}
                height={108}
                className="w-[108px] h-[108px]"
              />
            </div>
            <div className="min-w-0 space-y-2">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-sky-300">
                <Smartphone className="w-3.5 h-3.5 shrink-0" />
                <span>Пульт на телефоні</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Скануйте камерою телефону, щоб сфотографувати екран телевізора чи
                монітора одразу після матчу.
              </p>
              <button
                type="button"
                onClick={handleCopyTmaUrl}
                className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-mono font-bold text-white inline-flex items-center gap-1.5 transition"
              >
                {copiedUrl ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-400" />
                    <span>Посилання скопійовано!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>bunker.co.ua/tma</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </section>

      {statusMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-400/15 border border-emerald-400/40 text-xs font-bold text-emerald-200">
          {statusMsg}
        </div>
      )}

      {/* 2. 12-COLUMN RESPONSIVE BENTO WORKSPACE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT / PRIMARY COLUMN (Active Match or Quick Tournament + Live 1v1 Radar & Challenges) */}
        <div className="lg:col-span-7 space-y-6">
          {activeMatch ? (
            <div className="rounded-[28px] p-5 sm:p-6 bg-gradient-to-br from-[#101C3B] to-[#070B16] border border-sky-400/40 space-y-4">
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
              <div className="rounded-[28px] p-5 sm:p-6 bg-[#090E1D] border border-amber-400/35 space-y-4">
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
                <div>
                  <div className="font-display text-lg sm:text-xl font-extrabold text-white">
                    {openTournament.title}
                  </div>
                  <p className="text-xs text-slate-300 mt-1">
                    {openTournament.subtitle}
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={quickBookPod}
                    className="py-3 px-4 rounded-full bg-gradient-to-r from-[#FDE68A] via-[#F5C451] to-[#D97706] text-[#050811] text-xs font-extrabold hover:brightness-110 transition"
                  >
                    Зайняти капсулу
                  </button>
                  <button
                    type="button"
                    onClick={() => setAutoVarDemoOpen(true)}
                    className="py-3 px-4 rounded-full bg-emerald-400/20 hover:bg-emerald-400/30 border border-emerald-400/40 text-xs font-extrabold text-emerald-200 inline-flex items-center justify-center gap-1.5 transition"
                  >
                    <Camera className="w-4 h-4 shrink-0" />
                    <span>AI Auto-VAR Демо</span>
                  </button>
                  <Link
                    href={`/tournaments/${openTournament.slug}`}
                    className="py-3 px-4 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-extrabold text-white inline-flex items-center justify-center gap-1.5 transition"
                  >
                    <span>Сторінка турніру</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            )
          )}

          {/* Live 1v1 Console Radar + Open Challenges Feed (with built-in @telegram privacy!) */}
          <LiveChallengeBoard
            initialReadyPlayers={readyList}
            initialChallenges={initialChallenges}
            currentUser={user}
          />
        </div>

        {/* RIGHT / SECONDARY COLUMN (Player Profile / Auth + ZSU Jar + Quick Arena Links) */}
        <div className="lg:col-span-5 space-y-6">
          {/* Onboarding or Player Card */}
          {user && !user.onboardingDone ? (
            <form
              onSubmit={handleCompleteOnboarding}
              className="glass-panel rounded-[28px] p-5 sm:p-6 border border-amber-400/40 space-y-3"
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
          ) : user ? (
            <div className="glass-panel rounded-[28px] p-5 sm:p-6 border border-emerald-400/30 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <PlayerAvatar
                    id={user.id}
                    nickname={user.nickname}
                    avatarUrl={user.avatarUrl}
                    badge={user.badge}
                    eloRating={user.eloRating}
                    isReadyNow={isReady}
                    size="lg"
                  />
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-300 font-bold">
                      Активний БУНКЕР ID
                    </div>
                    <div className="font-display text-lg font-black text-white truncate">
                      {user.nickname}
                    </div>
                    <div className="text-xs font-mono text-slate-300">
                      {user.platform} • EA: {user.eaId}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono text-xl font-black text-amber-300">
                    {user.eloRating}
                  </div>
                  <div className="text-[10px] font-mono text-slate-400">ELO</div>
                </div>
              </div>
              <Link
                href={`/players/${encodeURIComponent(user.nickname)}`}
                className="w-full py-2.5 px-4 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-extrabold text-white flex items-center justify-center gap-1.5 transition"
              >
                <span>Відкрити мій Паспорт гравця</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          ) : (
            <div className="glass-panel rounded-[28px] p-5 sm:p-6 border border-white/15 space-y-3.5">
              <div className="text-sm font-extrabold text-white flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-amber-300" />
                <span>Авторизація БУНКЕР ID</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Увійдіть або створіть картку гравця за 15 секунд, щоб
                бронювати 3D-капсули, кидати виклики 1v1 та завантажувати фото
                матчів.
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    window.dispatchEvent(
                      new CustomEvent('bunker:open-auth', {
                        detail: { tab: 'login' },
                      })
                    )
                  }
                  className="py-2.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-extrabold text-white transition"
                >
                  Увійти
                </button>
                <button
                  type="button"
                  onClick={() =>
                    window.dispatchEvent(
                      new CustomEvent('bunker:open-auth', {
                        detail: { tab: 'register' },
                      })
                    )
                  }
                  className="py-2.5 rounded-full bg-gradient-to-r from-[#FDE68A] via-[#F5C451] to-[#D97706] text-[#050811] text-xs font-extrabold hover:brightness-110 transition"
                >
                  ⚡ Реєстрація 15с
                </button>
              </div>
            </div>
          )}

          {/* LIVE ZSU CHARITY JAR CARD */}
          <section className="relative rounded-[28px] overflow-hidden border border-emerald-400/35 p-5 sm:p-6 space-y-3.5 bg-[#07111A]">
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

            <p className="text-xs text-slate-300 leading-relaxed">
              Посилання автоматично підставляє ваш нікнейм у коментар для
              видачі шеврону{' '}
              <strong className="text-emerald-300">МЕЦЕНАТ ЗСУ</strong> та
              підсвітки на табло Бункера:
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() =>
                  window.dispatchEvent(new CustomEvent('bunker:open-jar'))
                }
                className="py-2.5 px-4 rounded-full bg-gradient-to-r from-emerald-400 to-teal-300 text-[#04100C] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 hover:brightness-110 transition"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Поповнити Банку / QR</span>
              </button>
              <a
                href={personalizedJarUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="py-2.5 px-4 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-extrabold text-white inline-flex items-center justify-center gap-1.5 transition"
              >
                <span>Monobank прямий лінк</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </section>

          {/* QUICK NAVIGATION GRID */}
          <section className="glass-panel rounded-[28px] p-5 sm:p-6 border border-white/10 space-y-3">
            <div className="text-xs font-mono uppercase tracking-wider text-slate-400 font-bold">
              Швидкий перехід по Арені
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <Link
                href="/"
                className="p-3.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 flex items-center gap-2.5 text-xs font-bold text-white transition"
              >
                <Compass className="w-4 h-4 text-amber-300 shrink-0" />
                <span>3D Бункер (128 місць)</span>
              </Link>
              <Link
                href={
                  liveTournament
                    ? `/tournaments/${liveTournament.slug}`
                    : '/tournaments'
                }
                className="p-3.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 flex items-center gap-2.5 text-xs font-bold text-white transition"
              >
                <Trophy className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>Сітка Плей-офф</span>
              </Link>
              <Link
                href="/leaderboard"
                className="p-3.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 flex items-center gap-2.5 text-xs font-bold text-white transition"
              >
                <Award className="w-4 h-4 text-sky-300 shrink-0" />
                <span>Рейтинг &amp; ELO</span>
              </Link>
              <Link
                href="/rules"
                className="p-3.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 flex items-center gap-2.5 text-xs font-bold text-white transition"
              >
                <Scale className="w-4 h-4 text-amber-200 shrink-0" />
                <span>Регламент &amp; 165.1.39</span>
              </Link>
            </div>
          </section>
        </div>
      </div>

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
