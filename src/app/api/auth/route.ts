import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { hashPassword, uid, verifyPassword } from '@/lib/crypto-utils';
import {
  clearSessionCookie,
  getActiveReadyMap,
  getCurrentUser,
  isPrivilegedRole,
  mapUserRow,
  setSessionCookie,
} from '@/lib/session';
import { updateUserProfile } from '@/lib/tournament-engine';
import type { PlatformType } from '@/lib/types';

export const runtime = 'nodejs';

export async function GET() {
  const user = await getCurrentUser();
  return NextResponse.json({ user });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const action = String(body.action || '');
    const db = getDb();

    if (action === 'logout') {
      await clearSessionCookie();
      return NextResponse.json({ ok: true, user: null });
    }

    if (action === 'quick_demo') {
      if (
        process.env.DISABLE_DEMO_SWITCH === 'true' ||
        process.env.NODE_ENV === 'production' ||
        body.role === 'ADMIN'
      ) {
        return NextResponse.json(
          { error: 'Вхід адміністратора можливий лише за паролем або Telegram ID.' },
          { status: 403 }
        );
      }
      const row = db
        .prepare("SELECT * FROM users WHERE nickname = 'BRS_Nederfox' LIMIT 1")
        .get();
      if (!row) {
        return NextResponse.json(
          { error: 'Демо-акаунт не знайдено.' },
          { status: 404 }
        );
      }
      const user = mapUserRow(row, getActiveReadyMap());
      await setSessionCookie(user.id);
      return NextResponse.json({ ok: true, user });
    }

    if (action === 'login') {
      const identifier = String(body.identifier || '').trim();
      const password = String(body.password || '');
      if (!identifier || !password) {
        return NextResponse.json(
          { error: 'Введіть email або нікнейм та пароль.' },
          { status: 400 }
        );
      }

      const row = db
        .prepare(
          'SELECT * FROM users WHERE LOWER(email) = LOWER(?) OR LOWER(nickname) = LOWER(?)'
        )
        .get(identifier, identifier);

      if (
        !row ||
        !row.password_hash ||
        !verifyPassword(password, String(row.password_hash))
      ) {
        return NextResponse.json(
          { error: 'Невірний логін або пароль.' },
          { status: 401 }
        );
      }

      const user = mapUserRow(row, getActiveReadyMap());
      await setSessionCookie(user.id);
      return NextResponse.json({ ok: true, user });
    }

    // Швидкий 15-секундний вхід/реєстрація в 3 поля (EA ID + Платформа + Telegram + Пароль)
    if (action === 'fast_register') {
      const eaId = String(body.eaId || '').trim();
      const nickname = String(body.nickname || eaId).trim();
      const platform: PlatformType = ['PS5', 'PC', 'XBOX'].includes(body.platform)
        ? (body.platform as PlatformType)
        : 'PS5';
      const telegramRaw = String(body.telegram || '').trim();
      const password = String(body.password || '').trim();
      const city = String(body.city || 'Київ').trim() || 'Київ';

      if (!eaId || eaId.length < 2) {
        return NextResponse.json(
          { error: 'Вкажіть ваш EA ID / PSN ID для запрошень у матч 1v1.' },
          { status: 400 }
        );
      }
      if (!telegramRaw || telegramRaw.length < 2) {
        return NextResponse.json(
          { error: 'Вкажіть ваш @telegram для зв’язку з суперниками.' },
          { status: 400 }
        );
      }
      if (!password || password.length < 5) {
        return NextResponse.json(
          { error: 'Пароль має містити щонайменше 5 символів.' },
          { status: 400 }
        );
      }

      const dup = db
        .prepare('SELECT id FROM users WHERE LOWER(nickname) = LOWER(?)')
        .get(nickname);
      if (dup) {
        return NextResponse.json(
          {
            error:
              'Такий нікнейм вже зареєстрований на арені. Увійдіть за паролем або оберіть інший нік.',
          },
          { status: 409 }
        );
      }

      const id = uid('usr');
      const tgFormatted = telegramRaw.startsWith('@')
        ? telegramRaw
        : `@${telegramRaw}`;
      const colors = ['#00F59B', '#38BDF8', '#F5C451', '#A78BFA', '#22D3EE'];
      const color = colors[Math.floor(Math.random() * colors.length)];

      db.prepare(
        `
        INSERT INTO users (
          id, nickname, full_name, email, password_hash, city, platform, ea_id, telegram,
          role, badge, elo_rating, onboarding_done, avatar_color, created_at
        ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, 'PLAYER', 'NONE', 1200, 1, ?, ?)
      `
      ).run(
        id,
        nickname,
        nickname,
        hashPassword(password),
        city,
        platform,
        eaId,
        tgFormatted,
        color,
        new Date().toISOString()
      );

      const createdRow = db.prepare('SELECT * FROM users WHERE id = ?').get(id)!;
      const user = mapUserRow(createdRow, getActiveReadyMap());
      await setSessionCookie(user.id);
      return NextResponse.json({ ok: true, user });
    }

    if (action === 'register') {
      const nickname = String(body.nickname || '').trim();
      const fullName = String(body.fullName || nickname).trim();
      const emailRaw = String(body.email || '')
        .trim()
        .toLowerCase();
      const email = emailRaw || null;
      const password = String(body.password || '');
      const city = String(body.city || 'Київ').trim();
      const platform = ['PS5', 'PC', 'XBOX'].includes(body.platform)
        ? (body.platform as PlatformType)
        : null;
      const eaId = String(body.eaId || nickname).trim();
      const telegram = String(body.telegram || '').trim();

      if (!nickname || nickname.length < 3) {
        return NextResponse.json(
          { error: 'Ігровий нікнейм повинен містити щонайменше 3 символи.' },
          { status: 400 }
        );
      }
      if (!eaId || eaId.length < 2) {
        return NextResponse.json(
          { error: 'Вкажіть ваш EA ID / PSN ID для запрошень у матч 1v1.' },
          { status: 400 }
        );
      }
      if (!platform) {
        return NextResponse.json(
          { error: 'Оберіть вашу ігрову платформу (PS5, PC або Xbox).' },
          { status: 400 }
        );
      }
      if (!telegram || telegram.length < 2) {
        return NextResponse.json(
          { error: 'Вкажіть ваш Telegram для домовленості про матчі 1v1.' },
          { status: 400 }
        );
      }
      if (!password || password.length < 5) {
        return NextResponse.json(
          { error: 'Пароль має містити щонайменше 5 символів.' },
          { status: 400 }
        );
      }

      const dup = email
        ? db
            .prepare(
              'SELECT id FROM users WHERE LOWER(email) = LOWER(?) OR LOWER(nickname) = LOWER(?)'
            )
            .get(email, nickname)
        : db
            .prepare('SELECT id FROM users WHERE LOWER(nickname) = LOWER(?)')
            .get(nickname);
      if (dup) {
        return NextResponse.json(
          { error: 'Користувач з таким нікнеймом або email вже існує.' },
          { status: 409 }
        );
      }

      const id = uid('usr');
      const colors = ['#00F59B', '#38BDF8', '#F5C451', '#A78BFA', '#FB7185'];
      const color = colors[Math.floor(Math.random() * colors.length)];
      const tgFormatted = telegram.startsWith('@') ? telegram : `@${telegram}`;

      db.prepare(
        `
        INSERT INTO users (
          id, nickname, full_name, email, password_hash, city, platform, ea_id, telegram,
          role, badge, elo_rating, onboarding_done, avatar_color, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PLAYER', 'NONE', 1200, 1, ?, ?)
      `
      ).run(
        id,
        nickname,
        fullName || nickname,
        email,
        hashPassword(password),
        city || 'Київ',
        platform,
        eaId,
        tgFormatted,
        color,
        new Date().toISOString()
      );

      const createdRow = db
        .prepare('SELECT * FROM users WHERE id = ?')
        .get(id)!;
      const user = mapUserRow(createdRow, getActiveReadyMap());
      await setSessionCookie(user.id);
      return NextResponse.json({ ok: true, user });
    }

    if (action === 'update_profile' || action === 'complete_onboarding') {
      const current = await getCurrentUser();
      if (!current) {
        return NextResponse.json(
          { error: 'Необхідна авторизація.' },
          { status: 401 }
        );
      }

      const targetUserId =
        isPrivilegedRole(current.role) && body.targetUserId
          ? String(body.targetUserId)
          : current.id;

      const updated = updateUserProfile(targetUserId, {
        fullName:
          body.fullName !== undefined ? String(body.fullName) : undefined,
        city: body.city !== undefined ? String(body.city) : undefined,
        platform: ['PS5', 'PC', 'XBOX'].includes(body.platform)
          ? (body.platform as PlatformType)
          : undefined,
        eaId: body.eaId !== undefined ? String(body.eaId) : undefined,
        telegram:
          body.telegram !== undefined ? String(body.telegram) : undefined,
        payoutCard:
          body.payoutCard !== undefined ? String(body.payoutCard) : undefined,
        avatarColor:
          body.avatarColor !== undefined ? String(body.avatarColor) : undefined,
        avatarUrl:
          body.avatarUrl !== undefined ? String(body.avatarUrl) : undefined,
        onboardingDone: true,
        newPassword:
          body.newPassword !== undefined ? String(body.newPassword) : undefined,
      });

      return NextResponse.json({ ok: true, user: updated });
    }

    return NextResponse.json({ error: 'Невідома дія.' }, { status: 400 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Помилка сервера';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
