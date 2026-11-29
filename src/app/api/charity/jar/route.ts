import { NextResponse } from 'next/server';
import {
  buildPersonalizedJarUrl,
  getJarState,
  processIncomingJarDonation,
  syncMonobankJarFromApi,
} from '@/lib/monobank';
import { getCurrentUser, isPrivilegedRole } from '@/lib/session';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const amount = Number(searchParams.get('amount') || 100);
  const user = await getCurrentUser();
  const jar = getJarState(14);
  const personalizedUrl = buildPersonalizedJarUrl(user?.nickname, amount);

  return NextResponse.json({
    jar,
    personalizedUrl,
  });
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || !isPrivilegedRole(user.role)) {
      return NextResponse.json(
        { error: 'Лише адміністратор може синхронізувати або фіксувати ручні донати.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    if (body.action === 'sync_mono') {
      const jar = await syncMonobankJarFromApi();
      return NextResponse.json({ ok: true, jar });
    }

    if (body.action === 'record_donation') {
      const amountUah = Math.max(1, Number(body.amountUah || 100));
      const comment = String(body.comment || 'BUNKER ZSU');
      const res = processIncomingJarDonation({
        amountKopiyky: Math.round(amountUah * 100),
        comment,
        syncMode: 'FALLBACK',
      });
      return NextResponse.json({ ok: true, jar: res.state });
    }

    return NextResponse.json({ error: 'Невідома дія.' }, { status: 400 });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Помилка оновлення банки ЗСУ';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
