import { NextResponse } from 'next/server';
import { searchArena } from '@/lib/tournament-engine';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get('q') || '';
  const results = searchArena(q);
  return NextResponse.json({ ok: true, ...results });
}
