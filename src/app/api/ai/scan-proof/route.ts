import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { scanMatchProofWithGemini } from '@/lib/gemini-ai';
import { saveUploadedImage } from '@/lib/media-storage';
import { getCurrentUser } from '@/lib/session';
import { getMatchById } from '@/lib/tournament-engine';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const imageDataUrl = String(body.imageDataUrl || '');
    const matchId = body.matchId ? String(body.matchId) : null;
    const demoMode = Boolean(body.demoMode);

    if (!imageDataUrl) {
      return NextResponse.json(
        { error: 'Завантажте фото екрану або скріншот фінального свистка.' },
        { status: 400 }
      );
    }

    // Демо-пісочниця AI Auto-VAR доступна кожному гостю в пам'яті без запису на диск!
    if (demoMode) {
      const m = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/i.exec(
        imageDataUrl.trim()
      );
      if (!m) {
        return NextResponse.json(
          { error: 'Оберіть зображення формату JPG, PNG або WebP.' },
          { status: 400 }
        );
      }
      const mimeType = m[1];
      const base64Clean = m[2];
      const sha256 = crypto
        .createHash('sha256')
        .update(Buffer.from(base64Clean, 'base64'))
        .digest('hex');

      const scan = await scanMatchProofWithGemini({
        base64Clean,
        mimeType,
        player1Nickname: body.p1Nickname ? String(body.p1Nickname) : 'BRS_Nederfox',
        player2Nickname: body.p2Nickname ? String(body.p2Nickname) : 'BRS_Hasfer23',
        sha256,
      });

      return NextResponse.json({
        ok: true,
        demoMode: true,
        sha256,
        scan,
      });
    }

    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: 'Увійдіть у профіль гравця для сканування скріншоту Auto-VAR.' },
        { status: 401 }
      );
    }

    const saved = saveUploadedImage(imageDataUrl, 'matches');

    // Перевірка на повторне використання чужого/старого скріншоту по SHA-256
    const db = getDb();
    const reused = matchId
      ? db
          .prepare(
            'SELECT match_id FROM match_games WHERE proof_image_sha256 = ? AND match_id != ? LIMIT 1'
          )
          .get(saved.sha256, matchId)
      : db
          .prepare(
            'SELECT match_id FROM match_games WHERE proof_image_sha256 = ? LIMIT 1'
          )
          .get(saved.sha256);

    if (reused) {
      return NextResponse.json(
        {
          error:
            'Анти-чіт AI Auto-VAR: цей файл скріншоту вже був поданий в іншому матчі!',
        },
        { status: 409 }
      );
    }

    const match = matchId ? getMatchById(matchId) : null;
    const scan = await scanMatchProofWithGemini({
      base64Clean: saved.base64Clean,
      mimeType: saved.mimeType,
      player1Nickname: match?.player1?.nickname,
      player2Nickname: match?.player2?.nickname,
      sha256: saved.sha256,
    });

    return NextResponse.json({
      ok: true,
      proofImageUrl: saved.publicUrl,
      sha256: saved.sha256,
      scan,
    });
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : 'Помилка розпізнавання AI Auto-VAR';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
