import { NextResponse } from 'next/server';
import { getCurrentUser, isPrivilegedRole } from '@/lib/session';
import { isGeminiConfigured } from '@/lib/gemini-ai';
import { isMonobankConfigured } from '@/lib/monobank';
import { isTelegramConfigured } from '@/lib/telegram-bot';
import {
  cleanDemoDataForRelease,
  createTournament,
  getEaComplianceSummary,
  listTournaments,
  restoreDemoSeedData,
} from '@/lib/tournament-engine';
import type {
  ClubPoolType,
  CupType,
  GameMode,
  SeriesFormat,
  TournamentFormat,
} from '@/lib/types';

export const runtime = 'nodejs';

export async function GET() {
  const tournaments = listTournaments();
  const compliance = getEaComplianceSummary(2026);
  const integrations = {
    gemini: isGeminiConfigured(),
    telegram: isTelegramConfigured(),
    monobank: isMonobankConfigured(),
  };
  return NextResponse.json({ tournaments, compliance, integrations });
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || !isPrivilegedRole(user.role)) {
      return NextResponse.json(
        { error: 'Доступ дозволено лише адміністратору платформи.' },
        { status: 403 }
      );
    }

    const body = await req.json();

    if (body.action === 'clean_demo_data') {
      const mode = body.mode === 'full_wipe' ? 'full_wipe' : 'keep_cups';
      const result = cleanDemoDataForRelease(mode);
      return NextResponse.json({ ok: true, ...result });
    }

    if (body.action === 'restore_demo_data') {
      const result = restoreDemoSeedData();
      return NextResponse.json({ ok: true, ...result });
    }

    const maxPlayers = Math.min(
      128,
      Math.max(4, Math.floor(Number(body.maxPlayers) || 24))
    );

    const validFormats: TournamentFormat[] = [
      'UCL_SWISS',
      'GROUPS_2LEGS',
      'GROUPS_1LEG',
      'SINGLE_ELIM',
      'DOUBLE_ELIM',
    ];
    const format: TournamentFormat = validFormats.includes(body.format)
      ? body.format
      : 'UCL_SWISS';

    const validSeries: SeriesFormat[] = ['BO1', 'BO2_AGG', 'BO3', 'BO5'];
    const playoffSeriesFormat: SeriesFormat = validSeries.includes(
      body.playoffSeriesFormat
    )
      ? body.playoffSeriesFormat
      : 'BO3';
    const finalSeriesFormat: SeriesFormat = validSeries.includes(
      body.finalSeriesFormat
    )
      ? body.finalSeriesFormat
      : 'BO3';

    const tournament = createTournament({
      title: String(body.title || 'Новий Кубок БУНКЕР UA 1v1'),
      subtitle: String(body.subtitle || ''),
      cupType: (body.cupType === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY') as CupType,
      format,
      gameMode: (body.gameMode === 'ULTIMATE_TEAM'
        ? 'ULTIMATE_TEAM'
        : 'KICKOFF_CLUB_DRAFT') as GameMode,
      clubPool: (['ALL_TOP', 'BALANCED_45', 'ELITE_5', 'NONE'].includes(
        body.clubPool
      )
        ? body.clubPool
        : 'BALANCED_45') as ClubPoolType,
      equal95Ovr: Boolean(body.equal95Ovr),
      prizePoolUah: Number(body.prizePoolUah ?? 0),
      entryFeeUah: Number(body.entryFeeUah ?? 10),
      maxPlayers,
      swissRounds: Number(body.swissRounds ?? 5),
      qualifiersCount: Number(body.qualifiersCount ?? 8),
      playoffSeriesFormat,
      finalSeriesFormat,
      monthLabel: String(body.monthLabel || 'Сезон 2026/27'),
      startDate: String(body.startDate || '2026-12-10'),
      rulesNote: String(body.rulesNote || ''),
    });

    return NextResponse.json({ ok: true, tournament });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Помилка створення турніру';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
