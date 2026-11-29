import { cookies } from 'next/headers';
import { getDb } from './db';
import { signSessionToken, verifySessionToken } from './crypto-utils';
import type { PlatformType, User, UserBadge, UserRole } from './types';

export const SESSION_COOKIE_NAME = 'bunker_arena_v2_session';

export function isPrivilegedRole(role?: UserRole | null): boolean {
  return role === 'ADMIN' || role === 'OWNER' || role === 'REFEREE';
}

export function mapUserRow(
  row: Record<string, unknown>,
  readyMap?: Map<string, string>
): User {
  const id = String(row.id);
  const readyExp = readyMap?.get(id) ?? null;
  return {
    id,
    nickname: String(row.nickname),
    fullName: String(row.full_name || ''),
    email: row.email ? String(row.email) : '',
    telegramId:
      row.telegram_id !== null && row.telegram_id !== undefined
        ? Number(row.telegram_id)
        : null,
    telegramUsername: row.telegram_username
      ? String(row.telegram_username)
      : '',
    city: String(row.city || 'Київ'),
    platform: (String(row.platform || 'PS5') as PlatformType) || 'PS5',
    eaId: String(row.ea_id || ''),
    telegram: String(row.telegram || ''),
    role: String(row.role || 'PLAYER') as UserRole,
    badge: String(row.badge || 'NONE') as UserBadge,
    eloRating: Number(row.elo_rating ?? 1200),
    seasonPoints: Number(row.season_points ?? 0),
    wins: Number(row.wins ?? 0),
    draws: Number(row.draws ?? 0),
    losses: Number(row.losses ?? 0),
    goalsFor: Number(row.goals_for ?? 0),
    goalsAgainst: Number(row.goals_against ?? 0),
    tournamentsWon: Number(row.tournaments_won ?? 0),
    qualifiedAnnual: Boolean(Number(row.qualified_annual ?? 0)),
    telemetryGames: Number(row.telemetry_games ?? 0),
    avgXg: Number(row.avg_xg ?? 0),
    avgPossession: Number(row.avg_possession ?? 50),
    avgPassAcc: Number(row.avg_pass_acc ?? 84),
    totalDonatedKopiyky: Number(row.total_donated_kopiyky ?? 0),
    onboardingDone: Boolean(Number(row.onboarding_done ?? 1)),
    isReadyNow: Boolean(readyExp),
    readyExpiresAt: readyExp,
    avatarColor: String(row.avatar_color || '#00F59B'),
    avatarUrl: row.avatar_url ? String(row.avatar_url) : '',
    payoutCard: row.payout_card ? String(row.payout_card) : '',
    createdAt: String(row.created_at),
  };
}

export function getActiveReadyMap(): Map<string, string> {
  const db = getDb();
  const nowIso = new Date().toISOString();
  const rows = db
    .prepare('SELECT user_id, expires_at FROM ready_queue WHERE expires_at > ?')
    .all(nowIso);
  const map = new Map<string, string>();
  for (const r of rows) {
    map.set(String(r.user_id), String(r.expires_at));
  }
  return map;
}

export async function getCurrentUser(): Promise<User | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const userId = verifySessionToken(token);
  if (!userId) return null;

  const db = getDb();
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!row) return null;
  const readyMap = getActiveReadyMap();
  return mapUserRow(row, readyMap);
}

export async function setSessionCookie(userId: string) {
  const token = signSessionToken(userId);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}
