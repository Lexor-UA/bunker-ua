import { NextResponse } from 'next/server';
import { setSessionCookie } from '@/lib/session';
import {
  findOrCreateTelegramUser,
  isTelegramConfigured,
  verifyTelegramLoginWidget,
  verifyTelegramWebAppInitData,
} from '@/lib/telegram-bot';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    const body = await req.json();

    // 1) Telegram Mini App (window.Telegram.WebApp.initData)
    if (body.initData) {
      if (!isTelegramConfigured()) {
        return NextResponse.json(
          {
            error:
              'TELEGRAM_BOT_TOKEN ще не додано в змінні середовища. Використайте швидкий вхід за нікнеймом.',
          },
          { status: 503 }
        );
      }

      const tgUser = verifyTelegramWebAppInitData(String(body.initData));
      if (!tgUser) {
        return NextResponse.json(
          { error: 'Невірний підпис Telegram Mini App initData.' },
          { status: 401 }
        );
      }

      const user = findOrCreateTelegramUser(tgUser);
      await setSessionCookie(user.id);
      return NextResponse.json({ ok: true, user });
    }

    // 2) Telegram Login Widget on Web
    if (body.widgetData && typeof body.widgetData === 'object') {
      if (!isTelegramConfigured()) {
        return NextResponse.json(
          { error: 'TELEGRAM_BOT_TOKEN ще не налаштовано.' },
          { status: 503 }
        );
      }

      const valid = verifyTelegramLoginWidget(body.widgetData);
      if (!valid) {
        return NextResponse.json(
          { error: 'Підпис Telegram Login Widget не пройшов перевірку.' },
          { status: 401 }
        );
      }

      const wd = body.widgetData as Record<string, string | number>;
      const user = findOrCreateTelegramUser({
        id: Number(wd.id),
        username: wd.username ? String(wd.username) : undefined,
        first_name: wd.first_name ? String(wd.first_name) : undefined,
        last_name: wd.last_name ? String(wd.last_name) : undefined,
        photo_url: wd.photo_url ? String(wd.photo_url) : undefined,
      });
      await setSessionCookie(user.id);
      return NextResponse.json({ ok: true, user });
    }

    return NextResponse.json(
      { error: 'Не передано дані авторизації Telegram.' },
      { status: 400 }
    );
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Помилка авторизації Telegram';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
