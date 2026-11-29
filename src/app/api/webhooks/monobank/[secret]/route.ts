import { NextResponse } from 'next/server';
import { processIncomingJarDonation } from '@/lib/monobank';

export const runtime = 'nodejs';

// Monobank sends GET first to verify webhook availability (must return HTTP 200)
export async function GET() {
  return NextResponse.json({ ok: true, service: 'bunker-monobank-jar-webhook' });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ secret: string }> }
) {
  const { secret } = await context.params;
  const expected = process.env.MONOBANK_WEBHOOK_SECRET?.trim();
  if (expected && secret !== expected) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const payload = (await req.json()) as {
      type?: string;
      data?: {
        account?: string;
        statementItem?: {
          id?: string;
          amount?: number;
          balance?: number;
          comment?: string;
          description?: string;
        };
      };
    };

    if (payload.type === 'StatementItem' && payload.data?.statementItem) {
      const item = payload.data.statementItem;
      processIncomingJarDonation({
        externalId: item.id,
        accountId: payload.data.account,
        amountKopiyky: Number(item.amount ?? 0),
        newBalanceKopiyky:
          item.balance !== undefined ? Number(item.balance) : null,
        comment: item.comment || item.description || '',
        syncMode: 'WEBHOOK',
      });
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: true });
  }
}
