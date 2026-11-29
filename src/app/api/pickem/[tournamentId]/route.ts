import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/session';
import { getPickemData, savePickemBracket } from '@/lib/tournament-engine';

export const runtime = 'nodejs';

export async function GET(
  _req: Request,
  context: { params: Promise<{ tournamentId: string }> }
) {
  const { tournamentId } = await context.params;
  const user = await getCurrentUser();
  const data = getPickemData(tournamentId, user?.id ?? null);
  return NextResponse.json({ ok: true, ...data });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ tournamentId: string }> }
) {
  try {
    const { tournamentId } = await context.params;
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: 'Увійдіть у профіль, щоб зберегти прогноз Pick’em.' },
        { status: 401 }
      );
    }

    const body = await req.json();
    const picks =
      body.picks && typeof body.picks === 'object'
        ? (body.picks as Record<string, string>)
        : {};

    const saved = savePickemBracket({
      tournamentId,
      userId: user.id,
      picks,
    });
    const fresh = getPickemData(tournamentId, user.id);

    return NextResponse.json({ ok: true, ...saved, ...fresh });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Помилка збереження прогнозу';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
