'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BarChart3, HeartHandshake, Orbit, Swords, Trophy } from 'lucide-react';
import type { Match, User } from '@/lib/types';

interface MobileBottomDockProps {
  currentUser: User | null;
  activeMatch?: (Match & { tournamentSlug: string; tournamentTitle: string }) | null;
}

export function MobileBottomDock({
  currentUser,
  activeMatch = null,
}: MobileBottomDockProps) {
  const pathname = usePathname();

  // На чистих трансляційних оверлеях OBS приховуємо док
  if (pathname.startsWith('/overlay')) {
    return null;
  }

  const matchHref = activeMatch
    ? `/tournaments/${activeMatch.tournamentSlug}?match=${activeMatch.id}`
    : currentUser
      ? `/players/${encodeURIComponent(currentUser.nickname)}`
      : '/tournaments/october-cup-2026';

  const items = [
    { href: '/', label: '3D Арена', icon: Orbit, matchExact: true },
    { href: '/tournaments', label: 'Турніри', icon: Trophy, matchExact: false },
    {
      href: matchHref,
      label: activeMatch ? 'Мій Матч' : 'Профіль',
      icon: Swords,
      matchExact: false,
      highlight: Boolean(activeMatch),
    },
    {
      href: '/leaderboard',
      label: 'Рейтинг',
      icon: BarChart3,
      matchExact: false,
    },
    {
      href: '/tma',
      label: 'TMA / ЗСУ',
      icon: HeartHandshake,
      matchExact: false,
    },
  ];

  return (
    <nav
      aria-label="Швидка мобільна навігація"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 bg-[#050811]/92 border-t border-white/[0.1] backdrop-blur-2xl"
    >
      <div className="grid grid-cols-5 gap-1 max-w-md mx-auto">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = item.matchExact
            ? pathname === item.href
            : pathname.startsWith(item.href.split('?')[0]);
          return (
            <Link
              key={item.label}
              href={item.href}
              className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-2xl text-[0.64rem] font-bold transition-all ${
                item.highlight
                  ? 'bg-emerald-400/15 text-emerald-300 border border-emerald-400/35'
                  : isActive
                    ? 'bg-white/[0.1] text-amber-300'
                    : 'text-slate-400 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span className="truncate max-w-full">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
