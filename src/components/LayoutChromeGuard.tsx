'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import type { Match, User } from '@/lib/types';
import { AmbientBackground } from './AmbientBackground';
import { Footer } from './Footer';
import { MobileBottomDock } from './MobileBottomDock';
import { Navbar } from './Navbar';

interface LayoutChromeGuardProps {
  currentUser: User | null;
  disputedCount: number;
  activeMatch: (Match & { tournamentSlug: string; tournamentTitle: string }) | null;
  children: React.ReactNode;
}

export function LayoutChromeGuard({
  currentUser,
  disputedCount,
  activeMatch,
  children,
}: LayoutChromeGuardProps) {
  const pathname = usePathname();
  const isObsOverlay = pathname.startsWith('/overlay');
  const isSpatialHome = pathname === '/';

  if (isObsOverlay) {
    return (
      <div className="w-screen h-screen overflow-hidden bg-transparent">
        {children}
      </div>
    );
  }

  return (
    <>
      {!isSpatialHome && <AmbientBackground />}
      <Navbar
        currentUser={currentUser}
        disputedCount={disputedCount}
        activeMatch={activeMatch}
        compactSpatial={isSpatialHome}
      />
      <main className="flex-1 w-full pb-20 md:pb-0">
        {children}
      </main>
      {!isSpatialHome && <Footer />}
      <MobileBottomDock currentUser={currentUser} activeMatch={activeMatch} />
    </>
  );
}
