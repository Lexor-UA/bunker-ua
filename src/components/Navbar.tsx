'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ExternalLink,
  LogOut,
  Menu,
  Radio,
  Search,
  Swords,
  UserPlus,
  X,
  Zap,
} from 'lucide-react';
import type { Match, PlatformType, User } from '@/lib/types';
import { ZSU_MONOBANK_JAR_URL } from '@/lib/constants';
import { BrandLogo } from './BrandLogo';
import { ModalDialog } from './ModalDialog';
import { UaFlag } from './UaFlag';

interface NavbarProps {
  currentUser: User | null;
  disputedCount: number;
  activeMatch?: (Match & { tournamentSlug: string; tournamentTitle: string }) | null;
  compactSpatial?: boolean;
}

export function Navbar({
  currentUser,
  disputedCount,
  activeMatch = null,
  compactSpatial = false,
}: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [busy, setBusy] = useState(false);
  const [readyBusy, setReadyBusy] = useState(false);
  const [isReadyLocal, setIsReadyLocal] = useState(
    Boolean(currentUser?.isReadyNow)
  );
  const [error, setError] = useState<string | null>(null);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Швидка реєстрація в 3 поля (EA ID + Консоль + Telegram + Пароль)
  const [eaId, setEaId] = useState('');
  const [platform, setPlatform] = useState<PlatformType>('PS5');
  const [telegram, setTelegram] = useState('');
  const [city, setCity] = useState('');
  const [regPassword, setRegPassword] = useState('');

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 36);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setIsReadyLocal(Boolean(currentUser?.isReadyNow));
  }, [currentUser?.isReadyNow]);

  useEffect(() => {
    const onReadyChanged = (ev: Event) => {
      const custom = ev as CustomEvent<{ isReady?: boolean }>;
      if (typeof custom.detail?.isReady === 'boolean') {
        setIsReadyLocal(custom.detail.isReady);
      }
    };
    window.addEventListener('bunker:ready-changed', onReadyChanged);
    return () => window.removeEventListener('bunker:ready-changed', onReadyChanged);
  }, []);

  // Allow any child component (e.g. 3D Stadium HUD) to open the Auth Modal via custom event
  useEffect(() => {
    const handler = (ev: Event) => {
      const custom = ev as CustomEvent<{ tab?: 'login' | 'register' }>;
      setAuthTab(custom.detail?.tab || 'register');
      setError(null);
      setAuthOpen(true);
    };
    window.addEventListener('bunker:open-auth', handler);
    return () => window.removeEventListener('bunker:open-auth', handler);
  }, []);

  async function handleLogout() {
    setBusy(true);
    try {
      await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'logout' }),
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleReady() {
    if (!currentUser || readyBusy) return;
    setReadyBusy(true);
    try {
      if (isReadyLocal) {
        await fetch('/api/matchmaking/ready', { method: 'DELETE' });
        setIsReadyLocal(false);
        window.dispatchEvent(
          new CustomEvent('bunker:ready-changed', { detail: { isReady: false } })
        );
      } else {
        await fetch('/api/matchmaking/ready', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ durationMinutes: 60 }),
        });
        setIsReadyLocal(true);
        window.dispatchEvent(
          new CustomEvent('bunker:ready-changed', { detail: { isReady: true } })
        );
      }
      router.refresh();
    } finally {
      setReadyBusy(false);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'login', identifier, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Помилка входу');
        return;
      }
      setAuthOpen(false);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleFastRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'fast_register',
          eaId: eaId.trim(),
          nickname: eaId.trim(),
          platform,
          telegram: telegram.trim(),
          city: city.trim() || 'Київ',
          password: regPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Помилка створення профілю');
        return;
      }
      setAuthOpen(false);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const isAdmin =
    currentUser?.role === 'ADMIN' ||
    currentUser?.role === 'OWNER' ||
    currentUser?.role === 'REFEREE';

  const myOpponent =
    activeMatch && currentUser
      ? activeMatch.player1Id === currentUser.id
        ? activeMatch.player2
        : activeMatch.player1
      : null;

  const navLinks: Array<{ href: string; label: string; badge?: number }> = [
    { href: '/', label: '3D Бункер' },
    { href: '/tournaments', label: 'Турніри' },
    { href: '/leaderboard', label: 'Рейтинг' },
    { href: '/tma', label: 'Пульт' },
    { href: '/rules', label: 'Регламент' },
    ...(isAdmin
      ? [
          {
            href: '/admin',
            label: 'VAR',
            badge: disputedCount > 0 ? disputedCount : undefined,
          },
        ]
      : []),
  ];

  return (
    <>
      <header
        className={
          compactSpatial
            ? scrolled
              ? 'sticky md:fixed top-0 inset-x-0 z-40 border-b border-white/10 bg-[#060913]/95 md:backdrop-blur-2xl shadow-[0_12px_32px_rgba(0,0,0,0.85)] px-2.5 sm:px-6 py-2 md:py-2.5 transition-all'
              : 'sticky md:fixed top-0 inset-x-0 z-40 border-b border-white/10 md:border-none bg-[#060913] md:bg-transparent shadow-[0_10px_28px_rgba(0,0,0,0.85)] md:shadow-none md:pointer-events-none px-2.5 sm:px-6 pt-2 pb-1.5 md:py-0 md:pt-3.5 transition-all'
            : 'sticky top-0 z-40 border-b border-white/10 bg-[#060913] md:bg-[#060913]/90 shadow-[0_10px_28px_rgba(0,0,0,0.85)] md:backdrop-blur-2xl'
        }
      >
        <div
          className={
            compactSpatial
              ? 'max-w-[1680px] mx-auto flex items-center justify-between gap-2 sm:gap-3'
              : 'max-w-[1600px] mx-auto px-3 sm:px-8 lg:px-12 h-14 sm:h-[4.25rem] flex items-center justify-between gap-3 sm:gap-4'
          }
        >
          {/* Brand Pill */}
          <Link
            href="/"
            className={`pointer-events-auto group shrink-0 ${
              compactSpatial
                ? 'md:px-3.5 md:py-1.5 md:rounded-full md:bg-[#070A14]/80 md:border md:border-white/[0.12] md:backdrop-blur-2xl md:shadow-lg'
                : ''
            }`}
          >
            <BrandLogo size="sm" />
          </Link>

          {/* Segmented Spatial Capsule Navigation (Laptop md+ & Desktop xl+) */}
          <nav className="pointer-events-auto hidden md:flex items-center gap-0.5 lg:gap-1 bg-[#070A14]/85 p-1 rounded-full border border-white/[0.12] backdrop-blur-2xl shadow-lg">
            {navLinks.map((item) => {
              const isActive =
                item.href === '/'
                  ? pathname === '/'
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`relative px-2.5 lg:px-3.5 py-1.5 rounded-full text-[11px] lg:text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${
                    isActive
                      ? 'bg-gradient-to-r from-[#FDE68A] via-[#F5C451] to-[#D97706] text-[#05070E] shadow-sm font-extrabold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span className="px-1.5 py-0.5 leading-none rounded-full text-[0.6rem] font-mono font-extrabold bg-[#FF5C39] text-white">
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Right Action Pills */}
          <div className="pointer-events-auto hidden md:flex items-center gap-1.5 lg:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('bunker:open-search'))}
              title="Швидкий пошук гравців та турнірів (Ctrl+K)"
              className="px-2.5 lg:px-3 py-1.5 rounded-full bg-[#070A14]/85 hover:bg-white/10 border border-white/[0.12] text-[11px] font-bold text-slate-200 inline-flex items-center gap-1.5 transition-all"
            >
              <Search className="w-3.5 h-3.5 text-amber-300" />
              <span className="hidden lg:inline font-mono text-[10px] text-slate-400">
                Ctrl+K
              </span>
            </button>

            {!compactSpatial && (
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('bunker:open-jar'))}
                className="px-3 py-1.5 rounded-full bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/35 text-xs font-extrabold text-gold inline-flex items-center gap-1.5 whitespace-nowrap transition-all"
              >
                <UaFlag className="w-3.5 h-2.5 shrink-0" />
                <span className="hidden xl:inline">Банка ЗСУ</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            )}

            {currentUser ? (
              <div className="flex items-center gap-1.5 lg:gap-2 bg-[#070A14]/85 p-1 rounded-full border border-white/[0.12] backdrop-blur-2xl">
                <button
                  type="button"
                  disabled={readyBusy}
                  onClick={handleToggleReady}
                  title="Сповістити суперників, що ви зараз біля консолі і готові зіграти матч"
                  className={`px-2.5 lg:px-3 py-1.5 rounded-full text-[0.7rem] font-extrabold inline-flex items-center gap-1.5 transition-all ${
                    isReadyLocal
                      ? 'bg-emerald-400/20 text-emerald-300 border border-emerald-400/40 shadow-[0_0_15px_rgba(16,185,129,0.25)]'
                      : 'bg-white/[0.05] text-slate-300 hover:text-white border border-white/10'
                  }`}
                >
                  <Radio
                    className={`w-3 h-3 ${
                      isReadyLocal ? 'text-emerald-400 animate-pulse' : 'text-slate-400'
                    }`}
                  />
                  <span className="hidden lg:inline">
                    {isReadyLocal ? 'Біля консолі' : 'Я онлайн'}
                  </span>
                </button>

                {activeMatch && myOpponent && (
                  <Link
                    href={`/tournaments/${activeMatch.tournamentSlug}?match=${activeMatch.id}`}
                    className="hidden xl:inline-flex px-3 py-1.5 rounded-full bg-sky-400/15 hover:bg-sky-400/25 border border-sky-400/35 text-[0.7rem] font-extrabold text-sky-200 items-center gap-1.5 whitespace-nowrap transition-all"
                  >
                    <Swords className="w-3.5 h-3.5" />
                    <span>vs {myOpponent.nickname}</span>
                  </Link>
                )}

                <Link
                  href={`/players/${encodeURIComponent(currentUser.nickname)}`}
                  title="Відкрити БУНКЕР ID Паспорт гравця"
                  className="flex items-center gap-1.5 lg:gap-2 px-2.5 lg:px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.14] whitespace-nowrap transition-all"
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: currentUser.avatarColor }}
                  />
                  <span className="text-xs font-bold text-white max-w-[96px] lg:max-w-none truncate">
                    {currentUser.nickname}
                  </span>
                  <span className="px-1.5 lg:px-2 py-0.5 rounded-full text-[0.62rem] font-mono font-bold bg-white/[0.1] text-amber-200 tabular-nums">
                    {isAdmin ? 'VAR' : `${currentUser.eloRating}`}
                  </span>
                </Link>

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleLogout}
                  aria-label="Вийти з акаунта"
                  className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-white/[0.1] transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 bg-[#070A14]/85 p-1 rounded-full border border-white/[0.12] backdrop-blur-2xl">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('login');
                    setError(null);
                    setAuthOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-full text-xs font-bold text-slate-200 hover:text-white transition-all"
                >
                  Увійти
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('register');
                    setError(null);
                    setAuthOpen(true);
                  }}
                  className="px-3.5 py-1.5 rounded-full text-xs font-extrabold bg-gradient-to-r from-[#FDE68A] via-[#F5C451] to-[#D97706] text-[#05070E] hover:brightness-110 transition-all inline-flex items-center gap-1.5"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Старт</span>
                </button>
              </div>
            )}
          </div>

          {/* Mobile Quick Search + Auth + Burger (md:hidden) */}
          <div className="pointer-events-auto flex md:hidden items-center gap-1.5 shrink-0">
            <button
              type="button"
              aria-label="Пошук гравців та турнірів"
              onClick={() => window.dispatchEvent(new CustomEvent('bunker:open-search'))}
              className="p-2 rounded-full bg-[#070A14] border border-white/15 text-amber-300"
            >
              <Search className="w-4 h-4" />
            </button>
            {!currentUser ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('login');
                    setError(null);
                    setAuthOpen(true);
                  }}
                  className="px-2.5 py-1.5 rounded-full text-[11px] font-bold bg-white/[0.07] border border-white/15 text-slate-200 hover:text-white"
                >
                  Увійти
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('register');
                    setError(null);
                    setAuthOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-full text-[11px] font-extrabold bg-gradient-to-r from-[#FDE68A] via-[#F5C451] to-[#D97706] text-[#05070E] inline-flex items-center gap-1 shadow-sm"
                >
                  <Zap className="w-3 h-3" />
                  <span>Старт</span>
                </button>
              </>
            ) : (
              <Link
                href={`/players/${encodeURIComponent(currentUser.nickname)}`}
                className="px-2.5 py-1.5 rounded-full text-[11px] font-bold bg-white/[0.08] border border-white/15 text-white max-w-[105px] truncate"
              >
                {currentUser.nickname}
              </Link>
            )}
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Меню навігації"
              className="p-2 rounded-full bg-[#070A14] border border-white/15 text-slate-100"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Quick Command Drawer (Solid dark background, ZSU Jar, Ready Status & Auth) */}
        {mobileOpen && (
          <div className="pointer-events-auto md:hidden mt-2 mx-1 rounded-3xl border border-amber-400/30 bg-[#080C18] px-4 py-4 space-y-3 shadow-[0_24px_60px_rgba(0,0,0,0.95)]">
            <div className="text-[11px] font-mono uppercase tracking-wider text-amber-300 font-extrabold">
              Швидкий Пульт Гравця • BUNKER UA
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  window.dispatchEvent(new CustomEvent('bunker:open-jar'));
                }}
                className="px-4 py-2.5 rounded-2xl bg-amber-400/15 border border-amber-400/35 text-xs font-extrabold text-amber-200 flex items-center justify-between text-left"
              >
                <span className="inline-flex items-center gap-2">
                  <UaFlag className="w-4 h-3 shrink-0" />
                  <span>Банка ЗСУ (Monobank)</span>
                </span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </button>

              <Link
                href="/tma"
                onClick={() => setMobileOpen(false)}
                className="px-4 py-2.5 rounded-2xl bg-sky-400/15 border border-sky-400/35 text-xs font-extrabold text-sky-200 flex items-center justify-between"
              >
                <span>📱 Мобільний Пульт & AI-VAR</span>
                <span>→</span>
              </Link>

              <Link
                href="/rules"
                onClick={() => setMobileOpen(false)}
                className="px-4 py-2.5 rounded-2xl bg-white/[0.06] border border-white/15 text-xs font-extrabold text-slate-200 flex items-center justify-between"
              >
                <span>⚖️ Регламент &amp; Правила 1v1</span>
                <span>→</span>
              </Link>

              {isAdmin && (
                <Link
                  href="/admin"
                  onClick={() => setMobileOpen(false)}
                  className="px-4 py-2.5 rounded-2xl bg-emerald-400/15 border border-emerald-400/35 text-xs font-extrabold text-emerald-200 flex items-center justify-between"
                >
                  <span>⚙️ Студія Адміністратора</span>
                  <span>→</span>
                </Link>
              )}
            </div>

            <div className="pt-2 border-t border-white/10 flex flex-wrap gap-2">
              {currentUser && (
                <button
                  type="button"
                  onClick={handleToggleReady}
                  className={`w-full px-4 py-2.5 rounded-full text-xs font-extrabold border ${
                    isReadyLocal
                      ? 'bg-emerald-400/20 text-emerald-300 border-emerald-400/40'
                      : 'bg-white/[0.06] text-slate-200 border-white/15'
                  }`}
                >
                  {isReadyLocal
                    ? '🟢 Статус активний: Я біля консолі ЗАРАЗ'
                    : 'Увімкнути «🟢 Я біля консолі ЗАРАЗ»'}
                </button>
              )}
              {!currentUser ? (
                <div className="w-full grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      setAuthTab('login');
                      setAuthOpen(true);
                    }}
                    className="px-4 py-2.5 rounded-full text-xs font-bold bg-white/10 text-white border border-white/15"
                  >
                    Увійти в акаунт
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      setAuthTab('register');
                      setAuthOpen(true);
                    }}
                    className="px-4 py-2.5 rounded-full text-xs font-extrabold bg-gradient-to-r from-[#FDE68A] via-[#F5C451] to-[#D97706] text-[#05070E]"
                  >
                    ⚡ Реєстрація 15с
                  </button>
                </div>
              ) : (
                <div className="w-full grid grid-cols-2 gap-2">
                  <Link
                    href={`/players/${encodeURIComponent(currentUser.nickname)}`}
                    onClick={() => setMobileOpen(false)}
                    className="px-4 py-2.5 rounded-full text-xs font-extrabold bg-white text-[#09090B] text-center"
                  >
                    Мій Паспорт
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      handleLogout();
                    }}
                    className="px-4 py-2.5 rounded-full text-xs font-semibold bg-white/10 text-slate-200 border border-white/15"
                  >
                    Вийти ({currentUser.nickname})
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Accessible Streamlined Auth Modal */}
      <ModalDialog
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        title={authTab === 'login' ? 'Вхід на BUNKER Арену' : 'Експрес-картка гравця (15 сек)'}
        subtitle="Єдиний БУНКЕР ID для 3D-трибуни, AI Auto-VAR та рейтингу ELO"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 p-1 rounded-full bg-[#080B14] border border-white/[0.12]">
            <button
              type="button"
              onClick={() => {
                setAuthTab('login');
                setError(null);
              }}
              className={`py-2 rounded-full text-xs font-bold transition-colors ${
                authTab === 'login'
                  ? 'bg-white text-[#09090B]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Вхід
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthTab('register');
                setError(null);
              }}
              className={`py-2 rounded-full text-xs font-bold transition-colors ${
                authTab === 'register'
                  ? 'bg-gradient-to-r from-[#FDE68A] to-[#F5C451] text-[#09090B]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Новий гравець
            </button>
          </div>

          {error && (
            <div className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200">
              {error}
            </div>
          )}

          {authTab === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-3.5">
              <div>
                <label
                  htmlFor="bunker-login-id"
                  className="block text-xs font-semibold text-slate-200 mb-1.5"
                >
                  Нікнейм або EA ID
                </label>
                <input
                  id="bunker-login-id"
                  name="username"
                  autoComplete="username"
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="BRS_Nederfox"
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#080B14] border border-white/15 text-sm text-white focus:outline-none focus:border-amber-300"
                />
              </div>
              <div>
                <label
                  htmlFor="bunker-login-pw"
                  className="block text-xs font-semibold text-slate-200 mb-1.5"
                >
                  Пароль
                </label>
                <input
                  id="bunker-login-pw"
                  name="password"
                  autoComplete="current-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#080B14] border border-white/15 text-sm text-white focus:outline-none focus:border-amber-300"
                />
              </div>
              <button
                type="submit"
                disabled={busy || !identifier.trim() || !password}
                className="w-full py-3 rounded-full font-extrabold text-sm bg-white text-[#09090B] hover:bg-neutral-100 disabled:opacity-45 transition-all"
              >
                {busy ? 'Вхід...' : 'Увійти на Арену'}
              </button>
              <div className="text-center text-[11px] text-slate-400 pt-1">
                Забули пароль? Напишіть арбітру в Telegram (@bunker_ua) або зайдіть через Мобільний пульт.
              </div>
            </form>
          ) : (
            <form onSubmit={handleFastRegister} className="space-y-3.5">
              <div>
                <label
                  htmlFor="bunker-reg-eaid"
                  className="block text-xs font-semibold text-slate-200 mb-1"
                >
                  EA ID / PSN Нікнейм *
                </label>
                <input
                  id="bunker-reg-eaid"
                  name="eaId"
                  autoComplete="username"
                  type="text"
                  required
                  minLength={2}
                  value={eaId}
                  onChange={(e) => setEaId(e.target.value)}
                  placeholder="Kyiv_Striker_UA"
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#080B14] border border-white/15 text-sm text-white focus:outline-none focus:border-amber-300"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(['PS5', 'PC', 'XBOX'] as const).map((plat) => (
                  <button
                    key={plat}
                    type="button"
                    onClick={() => setPlatform(plat)}
                    className={`py-2.5 rounded-2xl text-xs font-extrabold border transition-all ${
                      platform === plat
                        ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                        : 'bg-[#080B14] border-white/15 text-slate-300 hover:text-white'
                    }`}
                  >
                    {plat}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="bunker-reg-tg"
                    className="block text-xs font-semibold text-slate-200 mb-1"
                  >
                    Ваш @Telegram *
                  </label>
                  <input
                    id="bunker-reg-tg"
                    name="telegram"
                    type="text"
                    required
                    minLength={2}
                    value={telegram}
                    onChange={(e) => setTelegram(e.target.value)}
                    placeholder="@kyiv_striker"
                    className="w-full px-3.5 py-2.5 rounded-2xl bg-[#080B14] border border-white/15 text-sm text-white focus:outline-none focus:border-amber-300"
                  />
                </div>
                <div>
                  <label
                    htmlFor="bunker-reg-city"
                    className="block text-xs font-semibold text-slate-200 mb-1"
                  >
                    Місто
                  </label>
                  <input
                    id="bunker-reg-city"
                    name="city"
                    autoComplete="address-level2"
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Напр. Київ, Львів"
                    className="w-full px-3.5 py-2.5 rounded-2xl bg-[#080B14] border border-white/15 text-sm text-white focus:outline-none focus:border-amber-300"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="bunker-reg-pw"
                  className="block text-xs font-semibold text-slate-200 mb-1"
                >
                  Пароль (мін. 5 символів) *
                </label>
                <input
                  id="bunker-reg-pw"
                  name="new-password"
                  autoComplete="new-password"
                  type="password"
                  required
                  minLength={5}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#080B14] border border-white/15 text-sm text-white focus:outline-none focus:border-amber-300"
                />
              </div>

              <button
                type="submit"
                disabled={
                  busy ||
                  eaId.trim().length < 2 ||
                  telegram.trim().length < 2 ||
                  regPassword.length < 5
                }
                className="w-full py-3 rounded-full font-extrabold text-sm bg-gradient-to-r from-[#FDE68A] via-[#F5C451] to-[#D97706] text-[#05070E] hover:brightness-110 disabled:opacity-40 transition-all flex items-center justify-center gap-2"
              >
                <UserPlus className="w-4 h-4" />
                <span>
                  {busy ? 'Створення...' : 'Створити БУНКЕР ID за 1 клік'}
                </span>
              </button>
            </form>
          )}
        </div>
      </ModalDialog>
    </>
  );
}
