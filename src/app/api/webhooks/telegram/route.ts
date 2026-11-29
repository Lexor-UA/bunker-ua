import { NextResponse } from 'next/server';
import { handleTelegramWebhookUpdate } from '@/lib/telegram-bot';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (expectedSecret) {
    const headerSecret = req.headers.get('x-telegram-bot-api-secret-token');
    if (headerSecret !== expectedSecret) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
  }

  try {
    const update = (await req.json()) as Record<string, unknown>;
    await handleTelegramWebhookUpdate(update);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: true });
  }
}
