import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/session';
import {
  clearPlayerReadyStatus,
  listReadyPlayers,
  setPlayerReadyStatus,
} from '@/lib/tournament-engine';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const tournamentId = searchParams.get('tournamentId') || undefined;
  const readyPlayers = listReadyPlayers(tournamentId);
  return NextResponse.json({ ok: true, readyPlayers });
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: 'Увійдіть у профіль гравця, щоб увімкнути статус готовності.' },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    if (body.action === 'clear') {
      const readyPlayers = clearPlayerReadyStatus(user.id);
      return NextResponse.json({ ok: true, isReadyNow: false, readyPlayers });
    }

    const readyPlayers = setPlayerReadyStatus({
      userId: user.id,
      tournamentId: body.tournamentId ? String(body.tournamentId) : undefined,
      durationMinutes: Number(body.durationMinutes || 60),
      note: body.note ? String(body.note) : undefined,
    });

    return NextResponse.json({ ok: true, isReadyNow: true, readyPlayers });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Помилка оновлення черги матчів';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function DELETE() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: 'Необхідна авторизація.' },
      { status: 401 }
    );
  }
  const readyPlayers = clearPlayerReadyStatus(user.id);
  return NextResponse.json({ ok: true, isReadyNow: false, readyPlayers });
}
