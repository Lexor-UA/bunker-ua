'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BarChart3, Orbit, Smartphone, Swords, Trophy } from 'lucide-react';
import type { Match, User } from '@/lib/types';

interface MobileBottomDockProps {
  currentUser: User | null;
  activeMatch?: (Match & { tournamentSlug: string; tournamentTitle: string }) | null;
}

export function MobileBottomDock({
  activeMatch = null,
}: MobileBottomDockProps) {
  const pathname = usePathname();

  if (pathname.startsWith('/overlay')) {
    return null;
  }

  const duelHref = activeMatch
    ? `/tournaments/${activeMatch.tournamentSlug}?match=${activeMatch.id}`
    : '/#console-radar';

  const items = [
    { href: '/', label: '3D Бункер', icon: Orbit, matchExact: true },
    { href: '/tournaments', label: 'Турніри', icon: Trophy, matchExact: false },
    {
      href: duelHref,
      label: activeMatch ? 'Мій Матч' : 'Дуелі 1v1',
      icon: Swords,
      matchExact: true,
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
      label: 'Пульт',
      icon: Smartphone,
      matchExact: false,
    },
  ];

  return (
    <nav
      aria-label="Швидка мобільна навігація"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 bg-[#050811]/95 border-t border-white/[0.12] backdrop-blur-2xl shadow-[0_-10px_30px_rgba(0,0,0,0.7)]"
    >
      <div className="grid grid-cols-5 gap-1 max-w-md mx-auto">
        {items.map((item) => {
          const Icon = item.icon;
          const baseHref = item.href.split('?')[0].split('#')[0] || '/';
          const isActive = item.href.includes('#')
            ? false
            : item.matchExact
              ? pathname === baseHref
              : pathname.startsWith(baseHref);
          return (
            <Link
              key={item.label}
              href={item.href}
              className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-2xl text-[10.5px] font-extrabold transition-all ${
                item.highlight
                  ? 'bg-emerald-400/20 text-emerald-300 border border-emerald-400/45 shadow-[0_0_16px_rgba(16,185,129,0.2)]'
                  : isActive
                    ? 'bg-amber-400/20 text-amber-300 border border-amber-400/35'
                    : 'text-slate-300 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5 shrink-0" />
              <span className="truncate max-w-full">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
