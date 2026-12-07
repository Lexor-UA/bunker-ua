import React from 'react';
import { getJarState } from '@/lib/monobank';
import { getCurrentUser } from '@/lib/session';
import {
  computeGroupStandings,
  getActiveMatchForUser,
  getLeaderboard,
  getRecentTickerMatches,
  getTournamentMatches,
  getTournamentParticipants,
  listOpenChallenges,
  listReadyPlayers,
  listTournaments,
} from '@/lib/tournament-engine';
import { BunkerVault3D } from '@/components/BunkerVault3D';
import { EcosystemRoadmapSection } from '@/components/EcosystemRoadmapSection';
import { Footer } from '@/components/Footer';
import { HomeArenaShowcase } from '@/components/HomeArenaShowcase';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const currentUser = await getCurrentUser();
  const tournaments = listTournaments();
  const topPlayers = getLeaderboard().slice(0, 8);

  const liveTournament =
    tournaments.find((t) => t.status === 'PLAYOFF' || t.status === 'GROUP_STAGE') ??
    tournaments[0] ??
    null;
  const openTournament =
    tournaments.find((t) => t.status === 'REGISTRATION' && t.cupType === 'MONTHLY') ??
    tournaments.find((t) => t.status === 'REGISTRATION') ??
    null;

  const openParticipants = openTournament
    ? getTournamentParticipants(openTournament.id)
    : [];

  const arenaMatches = liveTournament ? getTournamentMatches(liveTournament.id) : [];
  const arenaStandings = liveTournament ? computeGroupStandings(liveTournament.id) : {};

  const tickerMatches = getRecentTickerMatches(6);
  const featuredMatch =
    tickerMatches.find((m) => m.status === 'SCHEDULED' && m.stage === 'PLAYOFF') ??
    tickerMatches[0] ??
    null;

  const activeUserMatch = currentUser ? getActiveMatchForUser(currentUser.id) : null;
  const jar = getJarState(10);
  const readyPlayers = listReadyPlayers();
  const openChallenges = listOpenChallenges(12);

  return (
    <div className="min-h-screen bg-[#04060B]">
      <BunkerVault3D
        tournaments={tournaments}
        liveTournament={liveTournament}
        openTournament={openTournament}
        openParticipants={openParticipants}
        featuredMatch={featuredMatch}
        tickerMatches={tickerMatches}
        topPlayers={topPlayers}
        currentUser={currentUser}
        activeUserMatch={activeUserMatch}
        initialJar={jar}
        initialReadyPlayers={readyPlayers}
        initialChallenges={openChallenges}
      />

      {liveTournament && (
        <div className="mx-auto max-w-[1600px] px-4 sm:px-8 lg:px-12 pb-12">
          <HomeArenaShowcase
            tournamentSlug={liveTournament.slug}
            tournamentTitle={liveTournament.title}
            matches={arenaMatches}
            standings={arenaStandings}
            currentUser={currentUser}
          />
        </div>
      )}

      <div className="mx-auto max-w-[1600px] px-4 sm:px-8 lg:px-12 pb-16">
        <EcosystemRoadmapSection />
      </div>

      <Footer />
    </div>
  );
}
