import { NextResponse } from 'next/server';
import { generateVarDisputeVerdict } from '@/lib/gemini-ai';
import { getCurrentUser, isPrivilegedRole } from '@/lib/session';
import { getMatchById, saveAiArbiterVerdict } from '@/lib/tournament-engine';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: 'Необхідна авторизація.' },
        { status: 401 }
      );
    }

    const body = await req.json();
    const matchId = String(body.matchId || '');
    const match = getMatchById(matchId);
    if (!match) {
      return NextResponse.json({ error: 'Матч не знайдено.' }, { status: 404 });
    }

    const isParticipant =
      user.id === match.player1Id || user.id === match.player2Id;
    if (!isPrivilegedRole(user.role) && !isParticipant) {
      return NextResponse.json(
        { error: 'Запит AI-вердикту доступний учасникам матчу або арбітру.' },
        { status: 403 }
      );
    }

    const verdict = await generateVarDisputeVerdict({
      match,
      additionalContext: body.additionalContext
        ? String(body.additionalContext)
        : '',
    });

    saveAiArbiterVerdict(match.id, verdict);

    return NextResponse.json({ ok: true, verdict });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Помилка генерації AI-вердикту VAR';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
