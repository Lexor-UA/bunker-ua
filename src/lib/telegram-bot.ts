import crypto from 'node:crypto';
import { getDb, runInTransaction } from './db';
import { uid } from './crypto-utils';
import { getActiveReadyMap, mapUserRow } from './session';
import type { User } from './types';

export function isTelegramConfigured(): boolean {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim());
}

export function getTelegramBotUsername(): string {
  return (process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || 'bunker_fc_bot')
    .replace(/^@/, '')
    .trim();
}

function getAppBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(
    /\/+$/,
    ''
  );
}

function isAdminTelegramId(tgId: number): boolean {
  const raw = process.env.ADMIN_TELEGRAM_IDS || '';
  const ids = raw
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);
  return ids.includes(tgId);
}

/**
 * Verifies Telegram Login Widget payload via SHA256(bot_token) HMAC
 */
export function verifyTelegramLoginWidget(
  data: Record<string, string | number>
): boolean {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return false;
  const receivedHash = String(data.hash || '');
  if (!receivedHash) return false;

  const authDate = Number(data.auth_date || 0);
  if (!authDate || Math.abs(Date.now() / 1000 - authDate) > 86_400) {
    return false;
  }

  const checkString = Object.keys(data)
    .filter((k) => k !== 'hash' && data[k] !== undefined && data[k] !== null)
    .sort()
    .map((k) => `${k}=${data[k]}`)
    .join('\n');

  const secretKey = crypto.createHash('sha256').update(token).digest();
  const computedHash = crypto
    .createHmac('sha256', secretKey)
    .update(checkString)
    .digest('hex');

  try {
    return crypto.timingSafeEqual(
      Buffer.from(computedHash, 'hex'),
      Buffer.from(receivedHash, 'hex')
    );
  } catch {
    return false;
  }
}

/**
 * Verifies Telegram Mini App (WebApp.initData) via HMAC-SHA256("WebAppData", bot_token)
 */
export function verifyTelegramWebAppInitData(initData: string): {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
} | null {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token || !initData) return null;

  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return null;

  const pairs: string[] = [];
  params.forEach((val, key) => {
    if (key !== 'hash') {
      pairs.push(`${key}=${val}`);
    }
  });
  pairs.sort();
  const dataCheckString = pairs.join('\n');

  const secretKey = crypto
    .createHmac('sha256', 'WebAppData')
    .update(token)
    .digest();
  const computed = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  try {
    const ok = crypto.timingSafeEqual(
      Buffer.from(computed, 'hex'),
      Buffer.from(hash, 'hex')
    );
    if (!ok) return null;
  } catch {
    return null;
  }

  const userRaw = params.get('user');
  if (!userRaw) return null;
  try {
    return JSON.parse(userRaw);
  } catch {
    return null;
  }
}

export function findOrCreateTelegramUser(tgUser: {
  id: number;
  username?: string;
  first_name?: string;
  last_name?: string;
  photo_url?: string;
  chatId?: string;
}): User {
  const db = getDb();
  return runInTransaction(db, () => {
    const existingByTgId = db
      .prepare('SELECT * FROM users WHERE telegram_id = ? LIMIT 1')
      .get(tgUser.id);

    const roleGrant = isAdminTelegramId(tgUser.id) ? 'ADMIN' : null;

    if (existingByTgId) {
      db.prepare(
        `
        UPDATE users
        SET telegram_username = COALESCE(NULLIF(?, ''), telegram_username),
            telegram_chat_id = COALESCE(?, telegram_chat_id),
            role = COALESCE(?, role),
            last_seen_at = ?
        WHERE id = ?
      `
      ).run(
        tgUser.username || '',
        tgUser.chatId || null,
        roleGrant,
        new Date().toISOString(),
        String(existingByTgId.id)
      );
      const updated = db
        .prepare('SELECT * FROM users WHERE id = ?')
        .get(String(existingByTgId.id))!;
      return mapUserRow(updated, getActiveReadyMap());
    }

    // Якщо гравець із Турніру #1 вже був у базі за @handle — прив'язуємо його Telegram ID без дублікату!
    if (tgUser.username) {
      const handle = `@${tgUser.username.toLowerCase()}`;
      const byHandle = db
        .prepare('SELECT * FROM users WHERE LOWER(telegram) = ? LIMIT 1')
        .get(handle);
      if (byHandle) {
        db.prepare(
          `
          UPDATE users
          SET telegram_id = ?, telegram_username = ?, telegram_chat_id = COALESCE(?, telegram_chat_id),
              role = COALESCE(?, role), last_seen_at = ?
          WHERE id = ?
        `
        ).run(
          tgUser.id,
          tgUser.username,
          tgUser.chatId || null,
          roleGrant,
          new Date().toISOString(),
          String(byHandle.id)
        );
        const updated = db
          .prepare('SELECT * FROM users WHERE id = ?')
          .get(String(byHandle.id))!;
        return mapUserRow(updated, getActiveReadyMap());
      }
    }

    const baseNick = (
      tgUser.username ||
      tgUser.first_name ||
      `Player_${String(tgUser.id).slice(-4)}`
    ).replace(/[^a-zA-Z0-9_а-яА-ЯіїєґІЇЄҐ]/g, '');

    let nickname = baseNick.slice(0, 20) || `Player_${String(tgUser.id).slice(-4)}`;
    const nickCollision = db
      .prepare('SELECT id FROM users WHERE LOWER(nickname) = LOWER(?)')
      .get(nickname);
    if (nickCollision) {
      nickname = `${nickname.slice(0, 15)}_${String(tgUser.id).slice(-3)}`;
    }

    const fullName = [tgUser.first_name, tgUser.last_name]
      .filter(Boolean)
      .join(' ')
      .trim();
    const id = uid('usr');
    const nowIso = new Date().toISOString();
    const colors = ['#00F59B', '#38BDF8', '#F5C451', '#A78BFA', '#22D3EE'];
    const color = colors[tgUser.id % colors.length];

    db.prepare(
      `
      INSERT INTO users (
        id, nickname, full_name, telegram_id, telegram_username, telegram_chat_id,
        city, platform, ea_id, telegram, role, badge, elo_rating, onboarding_done,
        avatar_color, avatar_url, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'Київ', 'PS5', ?, ?, ?, 'NONE', 1200, 0, ?, ?, ?)
    `
    ).run(
      id,
      nickname,
      fullName || nickname,
      tgUser.id,
      tgUser.username || '',
      tgUser.chatId || String(tgUser.id),
      nickname,
      tgUser.username ? `@${tgUser.username}` : `@id${tgUser.id}`,
      roleGrant || 'PLAYER',
      color,
      tgUser.photo_url || '',
      nowIso
    );

    const created = db.prepare('SELECT * FROM users WHERE id = ?').get(id)!;
    return mapUserRow(created, getActiveReadyMap());
  });
}

export async function sendTelegramMessage(params: {
  chatId: string | number;
  text: string;
  replyMarkup?: Record<string, unknown>;
}): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token || !params.chatId) return false;

  try {
    const resp = await fetch(
      `https://api.telegram.org/bot${token}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: params.chatId,
          text: params.text,
          parse_mode: 'HTML',
          reply_markup: params.replyMarkup,
        }),
      }
    );
    return resp.ok;
  } catch {
    return false;
  }
}

export async function notifyOpponentsPlayerReady(
  readyUserId: string,
  tournamentId: string
): Promise<void> {
  if (!isTelegramConfigured()) return;
  const db = getDb();
  const readyUser = db
    .prepare('SELECT nickname, platform, ea_id FROM users WHERE id = ?')
    .get(readyUserId);
  if (!readyUser) return;

  const openMatches = db
    .prepare(
      `
      SELECT id, player1_id, player2_id
      FROM matches
      WHERE tournament_id = ?
        AND status = 'SCHEDULED'
        AND (player1_id = ? OR player2_id = ?)
        AND player1_id IS NOT NULL
        AND player2_id IS NOT NULL
    `
    )
    .all(tournamentId, readyUserId, readyUserId);

  for (const m of openMatches) {
    const oppId =
      String(m.player1_id) === readyUserId
        ? String(m.player2_id)
        : String(m.player1_id);
    const opp = db
      .prepare('SELECT telegram_chat_id FROM users WHERE id = ?')
      .get(oppId);
    if (!opp?.telegram_chat_id) continue;

    await sendTelegramMessage({
      chatId: String(opp.telegram_chat_id),
      text:
        `🟢 <b>Ваш суперник біля консолі ЗАРАЗ!</b>\n\n` +
        `Гравець <b>${String(readyUser.nickname)}</b> (${String(readyUser.platform)} • EA ID: <code>${String(readyUser.ea_id)}</code>) чекає на матч з вами у БУНКЕР UA!`,
      replyMarkup: {
        inline_keyboard: [
          [
            {
              text: '⚡ Прийняти виклик (Check-In)',
              callback_data: `checkin_match:${String(m.id)}`,
            },
          ],
          [
            {
              text: '🏟 Відкрити 3D Арену',
              web_app: { url: `${getAppBaseUrl()}/tma` },
            },
          ],
        ],
      },
    });
  }
}

export async function notifyOpponentScoreSubmitted(params: {
  matchId: string;
  opponentUserId: string;
  submittedByNickname: string;
  score1: number;
  score2: number;
}): Promise<void> {
  if (!isTelegramConfigured()) return;
  const db = getDb();
  const opp = db
    .prepare('SELECT telegram_chat_id FROM users WHERE id = ?')
    .get(params.opponentUserId);
  if (!opp?.telegram_chat_id) return;

  await sendTelegramMessage({
    chatId: String(opp.telegram_chat_id),
    text:
      `⚽ <b>Подано результат матчу!</b>\n\n` +
      `Суперник <b>${params.submittedByNickname}</b> вніс рахунок <b>${params.score1} : ${params.score2}</b>.\n` +
      `Підтвердьте в 1 клік (або система Auto-VAR зарахує автоматично за 30 хв):`,
    replyMarkup: {
      inline_keyboard: [
        [
          {
            text: `✅ Підтвердити (${params.score1}:${params.score2})`,
            callback_data: `confirm_match:${params.matchId}`,
          },
          {
            text: '⚠️ Відкрити Спір VAR',
            callback_data: `dispute_match:${params.matchId}`,
          },
        ],
      ],
    },
  });
}

export async function handleTelegramWebhookUpdate(
  update: Record<string, unknown>
): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return;

  // 1) Обробка натискань inline-кнопок
  const callbackQuery = update.callback_query as
    | {
        id: string;
        from: { id: number; username?: string; first_name?: string };
        data?: string;
        message?: { chat?: { id: number } };
      }
    | undefined;

  if (callbackQuery?.data) {
    const actor = findOrCreateTelegramUser({
      ...callbackQuery.from,
      chatId: callbackQuery.message?.chat?.id
        ? String(callbackQuery.message.chat.id)
        : undefined,
    });

    const [action, matchId] = callbackQuery.data.split(':');
    const engine = await import('./tournament-engine');

    let replyText = 'Готово!';
    try {
      if (action === 'confirm_match' && matchId) {
        engine.confirmPendingMatch(matchId, actor);
        replyText = '✅ Рахунок матчу успішно підтверджено! Таблицю та ELO оновлено.';
      } else if (action === 'checkin_match' && matchId) {
        engine.checkInMatch(matchId, actor);
        replyText = '⚡ Ви підтвердили готовність (Check-In)! Запрошуйте суперника за EA ID.';
      } else if (action === 'dispute_match' && matchId) {
        engine.disputeMatch({
          matchId,
          actor,
          reason: 'Спір відкрито через кнопку Telegram-бота БУНКЕР UA',
        });
        replyText = '⚠️ Відкрито спір VAR. AI-Арбітр та Головний суддя повідомлені.';
      }
    } catch (err) {
      replyText = `Помилка: ${err instanceof Error ? err.message : 'невідома'}`;
    }

    await fetch(
      `https://api.telegram.org/bot${token}/answerCallbackQuery`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          callback_query_id: callbackQuery.id,
          text: replyText.slice(0, 195),
          show_alert: true,
        }),
      }
    ).catch(() => {});

    if (callbackQuery.message?.chat?.id) {
      await sendTelegramMessage({
        chatId: callbackQuery.message.chat.id,
        text: replyText,
      });
    }
    return;
  }

  // 2) Обробка текстових команд (/start, /ready)
  const message = update.message as
    | {
        chat: { id: number };
        from?: {
          id: number;
          username?: string;
          first_name?: string;
          last_name?: string;
        };
        text?: string;
      }
    | undefined;

  if (!message?.from) return;

  const user = findOrCreateTelegramUser({
    ...message.from,
    chatId: String(message.chat.id),
  });

  const text = (message.text || '').trim();
  if (text.startsWith('/ready')) {
    const engine = await import('./tournament-engine');
    engine.setPlayerReadyStatus({
      userId: user.id,
      durationMinutes: 60,
      note: 'Онлайн через Telegram /ready',
    });
    await sendTelegramMessage({
      chatId: message.chat.id,
      text: `🟢 <b>${user.nickname}</b>, ваш статус «Біля консолі ЗАРАЗ» увімкнено на 60 хв! Суперники отримали сповіщення.`,
    });
    return;
  }

  if (text.startsWith('/start')) {
    await sendTelegramMessage({
      chatId: message.chat.id,
      text:
        `🇺🇦 Вітаємо в <b>BUNKER ARENA OS 2.0</b>, <b>${user.nickname}</b>!\n\n` +
        `• Твій профіль синхронізовано з 3D-ареною EA SPORTS FC 1v1\n` +
        `• Команда <code>/ready</code> — сповістити суперників, що ти біля консолі\n` +
        `• Отримуй миттєві пуші про матчі та підтверджуй рахунок в 1 тап!`,
      replyMarkup: {
        inline_keyboard: [
          [
            {
              text: '🏟 Відкрити 3D Арену БУНКЕР UA',
              web_app: { url: `${getAppBaseUrl()}/tma` },
            },
          ],
        ],
      },
    });
  }
}
