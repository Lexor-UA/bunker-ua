'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import type { JarState, Match, User } from '@/lib/types';
import { AmbientBackground } from './AmbientBackground';
import { AutoVarDemoModal } from './AutoVarDemoModal';
import { CommandSearchModal } from './CommandSearchModal';
import { Footer } from './Footer';
import { MobileBottomDock } from './MobileBottomDock';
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
  const [searchOpen, setSearchOpen] = useState(false);
  const [autoVarDemoOpen, setAutoVarDemoOpen] = useState(false);

  useEffect(() => {
    const onOpenJar = () => setGlobalJarOpen(true);
    const onOpenSearch = () => setSearchOpen(true);
    const onOpenAutoVar = () => setAutoVarDemoOpen(true);
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('bunker:open-jar', onOpenJar);
    window.addEventListener('bunker:open-search', onOpenSearch);
    window.addEventListener('bunker:open-autovar-demo', onOpenAutoVar);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('bunker:open-jar', onOpenJar);
      window.removeEventListener('bunker:open-search', onOpenSearch);
      window.removeEventListener('bunker:open-autovar-demo', onOpenAutoVar);
      window.removeEventListener('keydown', onKeyDown);
    };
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
      <main className="flex-1 w-full pb-20 md:pb-0">
        {children}
      </main>
      {!isSpatialHome && <Footer />}
      <MobileBottomDock currentUser={currentUser} activeMatch={activeMatch} />
      <CommandSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
      />
      <AutoVarDemoModal
        open={autoVarDemoOpen}
        onClose={() => setAutoVarDemoOpen(false)}
      />
      <MonobankJarModal
        isOpen={globalJarOpen}
        onClose={() => setGlobalJarOpen(false)}
        jar={jar}
        currentUser={currentUser}
      />
    </>
  );
}
