import { NextResponse } from 'next/server';
import { getCurrentUser, isPrivilegedRole } from '@/lib/session';
import {
  acceptOpenChallenge,
  cancelOpenChallenge,
  confirmChallengeScore,
  createOpenChallenge,
  listOpenChallenges,
  submitChallengeScore,
} from '@/lib/tournament-engine';
import type { GameMode, PlatformType } from '@/lib/types';

export const runtime = 'nodejs';

export async function GET() {
  const challenges = listOpenChallenges();
  return NextResponse.json({ ok: true, challenges });
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: 'Увійдіть у БУНКЕР ID, щоб кидати або приймати виклики 1v1.' },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || 'create');

    if (action === 'create') {
      const platform = (['PS5', 'PC', 'XBOX', 'ANY'].includes(String(body.platform))
        ? String(body.platform)
        : 'PS5') as PlatformType | 'ANY';
      const gameMode = (body.gameMode === 'KICKOFF_CLUB_DRAFT'
        ? 'KICKOFF_CLUB_DRAFT'
        : 'ULTIMATE_TEAM') as GameMode;
      const seriesFormat = body.seriesFormat === 'BO3' ? 'BO3' : 'BO1';
      const isRanked = body.isRanked !== undefined ? Boolean(body.isRanked) : true;
      const targetOpponentId = body.targetOpponentId
        ? String(body.targetOpponentId)
        : null;

      const challenges = createOpenChallenge({
        userId: user.id,
        platform,
        gameMode,
        eloMin: body.eloMin !== undefined ? Number(body.eloMin) : undefined,
        eloMax: body.eloMax !== undefined ? Number(body.eloMax) : undefined,
        note: body.note ? String(body.note) : undefined,
        isRanked,
        seriesFormat,
        targetOpponentId,
      });
      return NextResponse.json({ ok: true, challenges });
    }

    if (action === 'accept') {
      const challengeId = String(body.challengeId || '');
      if (!challengeId) {
        return NextResponse.json({ error: 'Не вказано ID виклику.' }, { status: 400 });
      }
      const challenges = acceptOpenChallenge({ challengeId, userId: user.id });
      return NextResponse.json({ ok: true, challenges });
    }

    if (action === 'submit_score') {
      const challengeId = String(body.challengeId || '');
      if (!challengeId) {
        return NextResponse.json({ error: 'Не вказано ID дуелі.' }, { status: 400 });
      }
      const challenges = submitChallengeScore({
        challengeId,
        actor: user,
        score1: Number(body.score1),
        score2: Number(body.score2),
        proofImageUrl: body.proofImageUrl ? String(body.proofImageUrl) : null,
      });
      return NextResponse.json({ ok: true, challenges });
    }

    if (action === 'confirm_score') {
      const challengeId = String(body.challengeId || '');
      if (!challengeId) {
        return NextResponse.json({ error: 'Не вказано ID дуелі.' }, { status: 400 });
      }
      const challenges = confirmChallengeScore({
        challengeId,
        actor: user,
      });
      return NextResponse.json({ ok: true, challenges });
    }

    if (action === 'cancel') {
      const challengeId = String(body.challengeId || '');
      const challenges = cancelOpenChallenge({
        challengeId,
        userId: user.id,
        isAdmin: isPrivilegedRole(user.role),
      });
      return NextResponse.json({ ok: true, challenges });
    }

    return NextResponse.json({ error: 'Невідома дія.' }, { status: 400 });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Помилка обробки виклику 1v1';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
