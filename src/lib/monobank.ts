import { getDb, runInTransaction } from './db';
import { uid } from './crypto-utils';
import { emitRealtimeEvent } from './event-bus';
import { ZSU_MONOBANK_CARD, ZSU_MONOBANK_JAR_URL } from './constants';
import type { JarDonation, JarState } from './types';

const DEFAULT_SEND_ID = process.env.MONOBANK_JAR_SEND_ID || 'jar/6aFeFX1Lk2';

let lastMonoPollMs = 0;

export function isMonobankConfigured(): boolean {
  return Boolean(process.env.MONOBANK_TOKEN?.trim());
}

export function buildPersonalizedJarUrl(
  nickname?: string | null,
  amountUah = 100
): string {
  const base = ZSU_MONOBANK_JAR_URL;
  const params = new URLSearchParams();
  if (amountUah > 0) {
    params.set('a', String(Math.round(amountUah)));
  }
  if (nickname && nickname.trim()) {
    params.set('t', `BUNKER ${nickname.trim()}`);
  } else {
    params.set('t', 'BUNKER ZSU');
  }
  return `${base}?${params.toString()}`;
}

export function getJarState(limitDonations = 12): JarState {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM jar_state WHERE send_id = ? LIMIT 1')
    .get(DEFAULT_SEND_ID) ??
    db.prepare('SELECT * FROM jar_state LIMIT 1').get();

  const sendId = row ? String(row.send_id) : DEFAULT_SEND_ID;
  const balanceKop = Number(row?.balance_kopiyky ?? 214500);
  const goalKop = Math.max(100, Number(row?.goal_kopiyky ?? 1000000));

  const donationRows = db
    .prepare(
      `
      SELECT d.*, u.nickname AS matched_nickname
      FROM jar_donations d
      LEFT JOIN users u ON u.id = d.matched_user_id
      WHERE d.send_id = ?
      ORDER BY d.donated_at DESC
      LIMIT ?
    `
    )
    .all(sendId, limitDonations);

  const recentDonations: JarDonation[] = donationRows.map((d) => {
    const kop = Number(d.amount_kopiyky ?? 0);
    return {
      id: String(d.id),
      sendId: String(d.send_id),
      tournamentId: d.tournament_id ? String(d.tournament_id) : null,
      matchedUserId: d.matched_user_id ? String(d.matched_user_id) : null,
      matchedNickname: d.matched_nickname ? String(d.matched_nickname) : null,
      amountKopiyky: kop,
      amountUah: Math.round(kop / 100),
      commentText: String(d.comment_text || ''),
      donatedAt: String(d.donated_at),
    };
  });

  const balanceUah = Math.round(balanceKop / 100);
  const goalUah = Math.round(goalKop / 100);
  const progressPct = Math.min(
    100,
    Math.round((balanceKop / goalKop) * 1000) / 10
  );

  return {
    sendId,
    jarUrl: ZSU_MONOBANK_JAR_URL,
    cardFormatted: ZSU_MONOBANK_CARD,
    title: row
      ? String(row.title)
      : 'БУНКЕР UA × Project Ukraine • Допомога воїнам ЗСУ',
    balanceKopiyky: balanceKop,
    balanceUah,
    goalKopiyky: goalKop,
    goalUah,
    progressPct,
    donorsCount: Number(row?.donors_count ?? 18),
    syncMode: (row?.sync_mode as JarState['syncMode']) || 'FALLBACK',
    updatedAt: row ? String(row.updated_at) : new Date().toISOString(),
    recentDonations,
  };
}

/**
 * Polls Monobank Personal API /personal/client-info (strictly >= 60s interval per Mono docs)
 * and updates ONLY the charity Jar balance & Jar account ID.
 */
export async function syncMonobankJarFromApi(): Promise<JarState> {
  const token = process.env.MONOBANK_TOKEN?.trim();
  if (!token) {
    return getJarState();
  }

  const nowMs = Date.now();
  if (nowMs - lastMonoPollMs < 61_000) {
    return getJarState();
  }
  lastMonoPollMs = nowMs;

  const resp = await fetch('https://api.monobank.ua/personal/client-info', {
    headers: { 'X-Token': token },
    cache: 'no-store',
  });
  if (!resp.ok) {
    return getJarState();
  }

  const data = (await resp.json()) as {
    jars?: Array<{
      id: string;
      sendId: string;
      title: string;
      balance: number;
      goal?: number;
    }>;
  };

  const jars = Array.isArray(data.jars) ? data.jars : [];
  const targetSuffix = DEFAULT_SEND_ID.replace(/^jar\//, '');
  const matchedJar = jars.find(
    (j) =>
      j.sendId === DEFAULT_SEND_ID ||
      (j.sendId && j.sendId.includes(targetSuffix))
  );

  if (matchedJar) {
    const db = getDb();
    const nowIso = new Date().toISOString();
    db.prepare(
      `
      UPDATE jar_state
      SET mono_jar_account_id = ?,
          title = COALESCE(?, title),
          balance_kopiyky = ?,
          goal_kopiyky = COALESCE(?, goal_kopiyky),
          sync_mode = CASE WHEN sync_mode = 'WEBHOOK' THEN 'WEBHOOK' ELSE 'POLLING' END,
          updated_at = ?
      WHERE send_id = ?
    `
    ).run(
      matchedJar.id,
      matchedJar.title || null,
      Number(matchedJar.balance ?? 0),
      matchedJar.goal ? Number(matchedJar.goal) : null,
      nowIso,
      DEFAULT_SEND_ID
    );

    const updated = getJarState();
    emitRealtimeEvent('jar:update', {
      data: {
        balanceUah: updated.balanceUah,
        progressPct: updated.progressPct,
      },
    });
    return updated;
  }

  return getJarState();
}

function matchPlayerFromComment(comment: string): {
  id: string;
  nickname: string;
} | null {
  if (!comment.trim()) return null;
  const db = getDb();
  const normalized = comment.toLowerCase();
  const players = db
    .prepare("SELECT id, nickname, ea_id FROM users WHERE role = 'PLAYER'")
    .all();

  for (const p of players) {
    const nick = String(p.nickname);
    const ea = String(p.ea_id || '');
    if (
      (nick.length >= 2 && normalized.includes(nick.toLowerCase())) ||
      (ea.length >= 3 && normalized.includes(ea.toLowerCase()))
    ) {
      return { id: String(p.id), nickname: nick };
    }
  }
  return null;
}

export function processIncomingJarDonation(params: {
  externalId?: string;
  accountId?: string;
  amountKopiyky: number;
  newBalanceKopiyky?: number | null;
  comment?: string;
  syncMode?: 'WEBHOOK' | 'FALLBACK';
}): { accepted: boolean; state: JarState } {
  const db = getDb();
  if (params.amountKopiyky <= 0) {
    return { accepted: false, state: getJarState() };
  }

  const jarRow = db
    .prepare('SELECT * FROM jar_state WHERE send_id = ? LIMIT 1')
    .get(DEFAULT_SEND_ID);

  // Strict privacy filter: if mono_jar_account_id is known, ignore transactions on personal cards!
  if (
    jarRow?.mono_jar_account_id &&
    params.accountId &&
    String(jarRow.mono_jar_account_id) !== params.accountId
  ) {
    return { accepted: false, state: getJarState() };
  }

  const donationId = params.externalId || uid('don');
  const alreadyRecorded = db
    .prepare('SELECT id FROM jar_donations WHERE id = ?')
    .get(donationId);
  if (alreadyRecorded) {
    return { accepted: false, state: getJarState() };
  }

  const commentText = (params.comment || '').trim().slice(0, 180);
  const matchedUser = matchPlayerFromComment(commentText);

  runInTransaction(db, () => {
    const nowIso = new Date().toISOString();
    const activeRegTrn = db
      .prepare(
        "SELECT id FROM tournaments WHERE status = 'REGISTRATION' ORDER BY created_at ASC LIMIT 1"
      )
      .get();
    const trnId = activeRegTrn ? String(activeRegTrn.id) : null;

    db.prepare(
      `
      INSERT INTO jar_donations (
        id, send_id, tournament_id, matched_user_id, amount_kopiyky, comment_text, donated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `
    ).run(
      donationId,
      DEFAULT_SEND_ID,
      trnId,
      matchedUser?.id ?? null,
      params.amountKopiyky,
      commentText,
      nowIso
    );

    const nextBalance =
      params.newBalanceKopiyky != null && params.newBalanceKopiyky > 0
        ? params.newBalanceKopiyky
        : Number(jarRow?.balance_kopiyky ?? 214500) + params.amountKopiyky;

    db.prepare(
      `
      UPDATE jar_state
      SET balance_kopiyky = ?,
          donors_count = donors_count + 1,
          sync_mode = ?,
          updated_at = ?
      WHERE send_id = ?
    `
    ).run(
      nextBalance,
      params.syncMode || 'WEBHOOK',
      nowIso,
      DEFAULT_SEND_ID
    );

    if (matchedUser) {
      db.prepare(
        `
        UPDATE users
        SET total_donated_kopiyky = total_donated_kopiyky + ?,
            badge = CASE WHEN badge = 'NONE' THEN 'PATRON_ZSU' ELSE badge END
        WHERE id = ?
      `
      ).run(params.amountKopiyky, matchedUser.id);

      if (trnId) {
        db.prepare(
          `
          UPDATE participants
          SET payment_status = 'VERIFIED_MONO'
          WHERE tournament_id = ? AND user_id = ?
        `
        ).run(trnId, matchedUser.id);
      }
    }
  });

  const state = getJarState();
  emitRealtimeEvent('jar:update', {
    data: {
      balanceUah: state.balanceUah,
      progressPct: state.progressPct,
      donorNickname: matchedUser?.nickname ?? null,
      amountUah: Math.round(params.amountKopiyky / 100),
    },
  });
  return { accepted: true, state };
}
