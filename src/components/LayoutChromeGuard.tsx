'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import type { JarState, Match, User } from '@/lib/types';
import { AmbientBackground } from './AmbientBackground';
import { Footer } from './Footer';
import { MonobankJarModal } from './MonobankJarModal';
import { Navbar } from './Navbar';

interface LayoutChromeGuardProps {
  currentUser: User | null;
  disputedCount: number;
  activeMatch: (Match & { tournamentSlug: string; tournamentTitle: string }) | null;
  jar: JarState;
  children: React.ReactNode;
}

export function LayoutChromeGuard({
  currentUser,
  disputedCount,
  activeMatch,
  jar,
  children,
}: LayoutChromeGuardProps) {
  const pathname = usePathname();
  const isObsOverlay = pathname.startsWith('/overlay');
  const isSpatialHome = pathname === '/';
  const [globalJarOpen, setGlobalJarOpen] = useState(false);

  useEffect(() => {
    const handler = () => setGlobalJarOpen(true);
    window.addEventListener('bunker:open-jar', handler);
    return () => window.removeEventListener('bunker:open-jar', handler);
  }, []);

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
      <main className="flex-1 w-full pb-12 md:pb-0">
        {children}
      </main>
      {!isSpatialHome && <Footer />}
      <MonobankJarModal
        isOpen={globalJarOpen}
        onClose={() => setGlobalJarOpen(false)}
        jar={jar}
        currentUser={currentUser}
      />
    </>
  );
}
