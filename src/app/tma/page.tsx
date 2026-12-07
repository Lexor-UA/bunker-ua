import React from 'react';
import {
  buildPersonalizedJarUrl,
  getJarState,
} from '@/lib/monobank';
import { getCurrentUser } from '@/lib/session';
import {
  getActiveMatchForUser,
  listOpenChallenges,
  listReadyPlayers,
  listTournaments,
} from '@/lib/tournament-engine';
import { TelegramMiniAppClient } from '@/components/TelegramMiniAppClient';

export const dynamic = 'force-dynamic';

export default async function TelegramMiniAppPage() {
  const currentUser = await getCurrentUser();
  const activeMatch = currentUser
    ? getActiveMatchForUser(currentUser.id)
    : null;
  const tournaments = listTournaments();
  const openTournament =
    tournaments.find(
      (t) => t.cupType === 'MONTHLY' && t.status === 'REGISTRATION'
    ) ?? null;
  const liveTournament =
    tournaments.find(
      (t) => t.status === 'PLAYOFF' || t.status === 'GROUP_STAGE'
    ) ?? null;

  const jar = getJarState(8);
  const personalizedJarUrl = buildPersonalizedJarUrl(
    currentUser?.nickname ?? null,
    100
  );
  const readyPlayers = listReadyPlayers();
  const openChallenges = listOpenChallenges(8);

  return (
    <TelegramMiniAppClient
      initialUser={currentUser}
      activeMatch={activeMatch}
      openTournament={openTournament}
      liveTournament={liveTournament}
      jar={jar}
      personalizedJarUrl={personalizedJarUrl}
      initialReadyPlayers={readyPlayers}
      initialChallenges={openChallenges}
    />
  );
}
