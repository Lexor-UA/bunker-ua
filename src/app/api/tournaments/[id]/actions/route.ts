import { NextResponse } from 'next/server';
import { getCurrentUser, isPrivilegedRole } from '@/lib/session';
import {
  computeGroupStandings,
  deleteTournament,
  fillTournamentWithDemoPlayers,
  finalizeTournamentAndAwardPoints,
  generatePlayoffBracket,
  getTournamentBySlugOrId,
  getTournamentMatches,
  getTournamentParticipants,
  registerPlayerForTournament,
  runClubDraft,
  runGroupDraw,
  runSwissRoundDraw,
  simulateRemainingGroupMatches,
  unregisterPlayerFromTournament,
  updateTournamentDetails,
} from '@/lib/tournament-engine';
import type {
  ClubPoolType,
  SeriesFormat,
  TournamentFormat,
} from '@/lib/types';

export const runtime = 'nodejs';

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const tournament = getTournamentBySlugOrId(id);
  if (!tournament) {
    return NextResponse.json({ error: 'Турнір не знайдено.' }, { status: 404 });
  }
  const participants = getTournamentParticipants(tournament.id);
  const matches = getTournamentMatches(tournament.id);
  const standings = computeGroupStandings(tournament.id);
  return NextResponse.json({
    ok: true,
    tournament,
    participants,
    matches,
    standings,
  });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: 'Спочатку увійдіть в акаунт гравця або адміністратора.' },
        { status: 401 }
      );
    }

    const body = await req.json();
    const action = String(body.action || '');

    if (action === 'register') {
      const slotNumber =
        body.slotNumber !== undefined && body.slotNumber !== null
          ? Number(body.slotNumber)
          : null;
      const participant = registerPlayerForTournament(id, user.id, slotNumber);
      return NextResponse.json({ ok: true, participant });
    }

    if (action === 'unregister') {
      unregisterPlayerFromTournament(id, user.id, user);
      return NextResponse.json({ ok: true });
    }

    if (!isPrivilegedRole(user.role)) {
      return NextResponse.json(
        { error: 'Ця дія доступна лише Головному Судді / Адміністратору.' },
        { status: 403 }
      );
    }

    if (action === 'remove_participant') {
      const targetUserId = String(body.userId || '');
      if (!targetUserId) {
        return NextResponse.json(
          { error: 'Не вказано ID гравця для виключення.' },
          { status: 400 }
        );
      }
      unregisterPlayerFromTournament(id, targetUserId, user);
      return NextResponse.json({ ok: true });
    }

    if (action === 'update_tournament') {
      const maxPlayers = Math.min(
        128,
        Math.max(4, Math.floor(Number(body.maxPlayers) || 16))
      );

      const updated = updateTournamentDetails(id, {
        title: String(body.title || ''),
        subtitle: String(body.subtitle || ''),
        format: body.format ? (String(body.format) as TournamentFormat) : undefined,
        prizePoolUah: Number(body.prizePoolUah ?? 0),
        entryFeeUah: Number(body.entryFeeUah ?? 0),
        maxPlayers,
        swissRounds:
          body.swissRounds !== undefined ? Number(body.swissRounds) : undefined,
        qualifiersCount:
          body.qualifiersCount !== undefined
            ? Number(body.qualifiersCount)
            : undefined,
        playoffSeriesFormat: body.playoffSeriesFormat
          ? (String(body.playoffSeriesFormat) as SeriesFormat)
          : undefined,
        finalSeriesFormat: body.finalSeriesFormat
          ? (String(body.finalSeriesFormat) as SeriesFormat)
          : undefined,
        monthLabel: String(body.monthLabel || ''),
        startDate: String(body.startDate || ''),
        rulesNote: String(body.rulesNote || ''),
        clubPool: ['ALL_TOP', 'BALANCED_45', 'ELITE_5', 'NONE'].includes(
          body.clubPool
        )
          ? (body.clubPool as ClubPoolType)
          : undefined,
        equal95Ovr:
          body.equal95Ovr !== undefined ? Boolean(body.equal95Ovr) : undefined,
      });
      return NextResponse.json({ ok: true, tournament: updated });
    }

    if (action === 'delete_tournament') {
      deleteTournament(id);
      return NextResponse.json({ ok: true });
    }

    if (action === 'fill_demo') {
      const added = fillTournamentWithDemoPlayers(id);
      return NextResponse.json({ ok: true, added });
    }

    if (action === 'club_draft') {
      const participants = runClubDraft(id);
      return NextResponse.json({ ok: true, participants });
    }

    if (action === 'group_draw') {
      const result = runGroupDraw(id);
      return NextResponse.json({ ok: true, ...result });
    }

    if (action === 'swiss_round') {
      const result = runSwissRoundDraw(id);
      return NextResponse.json({ ok: true, ...result });
    }

    if (action === 'simulate_groups') {
      const simulated = simulateRemainingGroupMatches(id);
      return NextResponse.json({ ok: true, simulated });
    }

    if (action === 'generate_playoff') {
      const playoffMatches = generatePlayoffBracket(id);
      return NextResponse.json({ ok: true, playoffMatches });
    }

    if (action === 'finalize') {
      const tournament = finalizeTournamentAndAwardPoints(id);
      return NextResponse.json({ ok: true, tournament });
    }

    return NextResponse.json({ error: 'Невідома дія.' }, { status: 400 });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Помилка виконання операції';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
