import type { Metadata } from 'next';
import { Inter, Manrope } from 'next/font/google';
import './globals.css';
import { ensureBackgroundWorkersRunning } from '@/lib/background-workers';
import { getJarState } from '@/lib/monobank';
import { getCurrentUser } from '@/lib/session';
import {
  getActiveMatchForUser,
  getPendingAndDisputedMatches,
} from '@/lib/tournament-engine';
import { LayoutChromeGuard } from '@/components/LayoutChromeGuard';

const inter = Inter({
  subsets: ['cyrillic', 'latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-inter',
  display: 'swap',
});

const manrope = Manrope({
  subsets: ['cyrillic', 'latin'],
  weight: ['600', '700', '800'],
  variable: '--font-manrope',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
  ),
  title:
    'БУНКЕР 1v1 • Підземна 3D Кібер-Арена EA SPORTS FC на підтримку ЗСУ',
  description:
    'Інтерактивна 3D кібер-арена БУНКЕР для онлайн-турнірів 1 на 1 в EA SPORTS FC (Швейцарка ЛЧ, Плей-офф BO3, Gemini Auto-VAR та жива Банка ЗСУ Project Ukraine).',
  icons: {
    icon: '/images/bunker-fc-crest.png',
    shortcut: '/images/bunker-fc-crest.png',
    apple: '/images/bunker-fc-crest.png',
  },
  openGraph: {
    title: 'БУНКЕР 1v1 • Підземна 3D Кібер-Арена України',
    description:
      'Онлайн-турніри 1 на 1 в EA SPORTS FC у форматі 3D Бункера: персональні ігрові капсули, AI Auto-VAR та жива банка ЗСУ (Project Ukraine).',
    images: ['/media/bunker-hero-duel.jpg'],
  },
};

export const dynamic = 'force-dynamic';

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  ensureBackgroundWorkersRunning();
  const currentUser = await getCurrentUser();
  const disputed = getPendingAndDisputedMatches();
  const activeMatch = currentUser
    ? getActiveMatchForUser(currentUser.id)
    : null;
  const jar = getJarState(10);

  return (
    <html
      lang="uk"
      suppressHydrationWarning
      className={`${inter.variable} ${manrope.variable}`}
    >
      <body
        suppressHydrationWarning
        className="relative font-sans antialiased flex flex-col min-h-screen selection:bg-amber-300/30 selection:text-white"
      >
        <LayoutChromeGuard
          currentUser={currentUser}
          disputedCount={disputed.length}
          activeMatch={activeMatch}
          jar={jar}
        >
          {children}
        </LayoutChromeGuard>
      </body>
    </html>
  );
}
