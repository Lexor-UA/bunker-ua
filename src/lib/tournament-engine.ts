import { getDb, runInTransaction } from './db';
import { getClubById, getClubsForPool } from './clubs';
import { hashPassword, shuffleCrypto, uid } from './crypto-utils';
import { emitRealtimeEvent } from './event-bus';
import { saveUploadedImage } from './media-storage';
import { seedDatabaseV2 } from './seed';
import {
  ANNUAL_DEFAULT_PRIZES,
  EA_ANNUAL_PRIZE_CAP_UAH,
  EA_ANNUAL_PRIZE_CAP_USD,
  EA_MAX_ENTRY_FEE_UAH,
  EA_MAX_ENTRY_FEE_USD,
  MONTHLY_DEFAULT_PRIZES,
  UAH_PER_USD_RATE,
  UKRAINIAN_CITIES,
} from './constants';
import { getActiveReadyMap, isPrivilegedRole, mapUserRow } from './session';
import type {
  AiArbiterVerdict,
  AiVerificationStatus,
  ArenaSearchResults,
  ClubPoolType,
  CupType,
  EaComplianceSummary,
  GameMode,
  GroupStandingRow,
  HeadToHeadSummary,
  Match,
  MatchGame,
  MatchMessage,
  MatchPlayerInfo,
  MatchStage,
  MatchStatus,
  OpenChallenge,
  Participant,
  PickemLeaderboardRow,
  PlatformType,
  PlayerProfileData,
  PlayerTournamentParticipation,
  PlayoffRound,
  PrizeTier,
  ReadyPlayerEntry,
  SeriesFormat,
  Tournament,
  TournamentFormat,
  TournamentStatus,
  User,
  UserBadge,
} from './types';

function mapTournamentRow(row: Record<string, unknown>): Tournament {
  let prizeBreakdown: PrizeTier[] = [];
  try {
    prizeBreakdown = JSON.parse(String(row.prize_breakdown_json || '[]'));
  } catch {
    prizeBreakdown = [];
  }
  return {
    id: String(row.id),
    slug: String(row.slug),
    title: String(row.title),
    subtitle: String(row.subtitle),
    cupType: String(row.cup_type || 'MONTHLY') as CupType,
    format: String(row.format || 'UCL_SWISS') as TournamentFormat,
    gameMode: String(row.game_mode || 'ULTIMATE_TEAM') as GameMode,
    clubPool: String(row.club_pool || 'NONE') as ClubPoolType,
    equal95Ovr: Boolean(Number(row.equal_95_ovr ?? 0)),
    prizePoolUah: Number(row.prize_pool_uah ?? 0),
    entryFeeUah: Number(row.entry_fee_uah ?? 0),
    maxPlayers: Number(row.max_players ?? 16),
    swissRounds: Number(row.swiss_rounds ?? 5),
    qualifiersCount: Number(row.qualifiers_count ?? 8),
    playoffSeriesFormat: String(
      row.playoff_series_format || 'BO1'
    ) as SeriesFormat,
    finalSeriesFormat: String(row.final_series_format || 'BO3') as SeriesFormat,
    autoConfirmMinutes: Number(row.auto_confirm_minutes ?? 30),
    pickemLocked: Boolean(Number(row.pickem_locked ?? 0)),
    groupSize: Number(row.group_size ?? 4),
    status: String(row.status || 'REGISTRATION') as TournamentStatus,
    seasonYear: Number(row.season_year ?? 2026),
    monthLabel: String(row.month_label || ''),
    startDate: String(row.start_date || ''),
    rulesNote: String(row.rules_note || ''),
    prizeBreakdown,
    championUserId: row.champion_user_id ? String(row.champion_user_id) : null,
    participantCount:
      row.participant_count !== undefined
        ? Number(row.participant_count)
        : undefined,
    completedMatchCount:
      row.completed_match_count !== undefined
        ? Number(row.completed_match_count)
        : undefined,
    totalMatchCount:
      row.total_match_count !== undefined
        ? Number(row.total_match_count)
        : undefined,
    championNickname: row.champion_nickname
      ? String(row.champion_nickname)
      : null,
    createdAt: String(row.created_at),
  };
}

export function listTournaments(): Tournament[] {
  const db = getDb();
  const rows = db
    .prepare(
      `
      SELECT
        t.*,
        (SELECT COUNT(*) FROM participants p WHERE p.tournament_id = t.id) AS participant_count,
        (SELECT COUNT(*) FROM matches m WHERE m.tournament_id = t.id AND m.status = 'COMPLETED') AS completed_match_count,
        (SELECT COUNT(*) FROM matches m WHERE m.tournament_id = t.id) AS total_match_count,
        u.nickname AS champion_nickname
      FROM tournaments t
      LEFT JOIN users u ON u.id = t.champion_user_id
      ORDER BY
        CASE t.cup_type WHEN 'ANNUAL' THEN 0 ELSE 1 END DESC,
        t.start_date ASC
    `
    )
    .all();
  return rows.map(mapTournamentRow);
}

export function getTournamentBySlugOrId(slugOrId: string): Tournament | null {
  const db = getDb();
  const row = db
    .prepare(
      `
      SELECT
        t.*,
        (SELECT COUNT(*) FROM participants p WHERE p.tournament_id = t.id) AS participant_count,
        (SELECT COUNT(*) FROM matches m WHERE m.tournament_id = t.id AND m.status = 'COMPLETED') AS completed_match_count,
        (SELECT COUNT(*) FROM matches m WHERE m.tournament_id = t.id) AS total_match_count,
        u.nickname AS champion_nickname
      FROM tournaments t
      LEFT JOIN users u ON u.id = t.champion_user_id
      WHERE t.slug = ? OR t.id = ?
    `
    )
    .get(slugOrId, slugOrId);
  if (!row) return null;
  return mapTournamentRow(row);
}

export function getTournamentParticipants(tournamentId: string): Participant[] {
  const db = getDb();
  const readyMap = getActiveReadyMap();
  const rows = db
    .prepare(
      `
      SELECT
        p.*,
        u.nickname,
        u.full_name,
        u.city,
        u.platform,
        u.ea_id,
        u.telegram,
        u.elo_rating,
        u.badge,
        u.season_points,
        u.avatar_color,
        u.avatar_url
      FROM participants p
      JOIN users u ON u.id = p.user_id
      WHERE p.tournament_id = ?
      ORDER BY p.slot_number ASC, u.elo_rating DESC, p.registered_at ASC
    `
    )
    .all(tournamentId);

  return rows.map((r) => {
    const uId = String(r.user_id);
    return {
      id: String(r.id),
      tournamentId: String(r.tournament_id),
      userId: uId,
      slotNumber: Number(r.slot_number ?? 1),
      seedPot: r.seed_pot !== null ? Number(r.seed_pot) : null,
      assignedClubId: r.assigned_club_id ? String(r.assigned_club_id) : null,
      groupName: r.group_name ? String(r.group_name) : null,
      playoffSeedLabel: r.playoff_seed_label
        ? String(r.playoff_seed_label)
        : null,
      paymentStatus: String(r.payment_status || 'FREE') as
        | 'FREE'
        | 'PAID'
        | 'VERIFIED_MONO',
      registeredAt: String(r.registered_at),
      nickname: String(r.nickname),
      fullName: String(r.full_name || ''),
      city: String(r.city || 'Київ'),
      platform: String(r.platform || 'PS5') as PlatformType,
      eaId: String(r.ea_id || ''),
      telegram: String(r.telegram || ''),
      eloRating: Number(r.elo_rating ?? 1200),
      badge: String(r.badge || 'NONE') as UserBadge,
      isReadyNow: readyMap.has(uId),
      seasonPoints: Number(r.season_points ?? 0),
      avatarColor: String(r.avatar_color || '#00F59B'),
      avatarUrl: r.avatar_url ? String(r.avatar_url) : '',
      club: getClubById(r.assigned_club_id ? String(r.assigned_club_id) : null),
    };
  });
}

function mapMatchGameRow(r: Record<string, unknown>): MatchGame {
  return {
    id: String(r.id),
    matchId: String(r.match_id),
    gameNumber: Number(r.game_number ?? 1),
    p1Goals: Number(r.p1_goals ?? 0),
    p2Goals: Number(r.p2_goals ?? 0),
    p1Penalties: r.p1_penalties !== null ? Number(r.p1_penalties) : null,
    p2Penalties: r.p2_penalties !== null ? Number(r.p2_penalties) : null,
    winnerId: r.winner_id ? String(r.winner_id) : null,
    submittedById: r.submitted_by_id ? String(r.submitted_by_id) : null,
    proofImageUrl: r.proof_image_path ? String(r.proof_image_path) : null,
    p1Xg: r.p1_xg !== null ? Number(r.p1_xg) : null,
    p2Xg: r.p2_xg !== null ? Number(r.p2_xg) : null,
    p1Shots: r.p1_shots !== null ? Number(r.p1_shots) : null,
    p2Shots: r.p2_shots !== null ? Number(r.p2_shots) : null,
    p1Possession: r.p1_possession !== null ? Number(r.p1_possession) : null,
    p2Possession: r.p2_possession !== null ? Number(r.p2_possession) : null,
    p1PassAcc: r.p1_pass_acc !== null ? Number(r.p1_pass_acc) : null,
    p2PassAcc: r.p2_pass_acc !== null ? Number(r.p2_pass_acc) : null,
    p1RedCards: Number(r.p1_red_cards ?? 0),
    p2RedCards: Number(r.p2_red_cards ?? 0),
    aiConfidence: r.ai_confidence !== null ? Number(r.ai_confidence) : null,
    createdAt: String(r.created_at),
  };
}

export function getTournamentMatches(tournamentId: string): Match[] {
  const db = getDb();
  const readyMap = getActiveReadyMap();
  const participants = getTournamentParticipants(tournamentId);
  const participantByUserId = new Map<string, Participant>(
    participants.map((p) => [p.userId, p])
  );

  const fallbackUsersById = new Map<string, User>();
  const getUserStmt = db.prepare('SELECT * FROM users WHERE id = ?');

  const toPlayerInfo = (userId: string | null): MatchPlayerInfo | null => {
    if (!userId) return null;
    const part = participantByUserId.get(userId);
    if (part) {
      return {
        id: part.userId,
        nickname: part.nickname,
        city: part.city,
        platform: part.platform,
        eaId: part.eaId,
        telegram: part.telegram,
        eloRating: part.eloRating,
        badge: part.badge,
        isReadyNow: part.isReadyNow,
        playoffSeedLabel: part.playoffSeedLabel,
        avatarColor: part.avatarColor,
        club: part.club,
      };
    }
    let usr = fallbackUsersById.get(userId);
    if (!usr) {
      const uRow = getUserStmt.get(userId);
      if (!uRow) return null;
      usr = mapUserRow(uRow, readyMap);
      fallbackUsersById.set(userId, usr);
    }
    return {
      id: usr.id,
      nickname: usr.nickname,
      city: usr.city,
      platform: usr.platform,
      eaId: usr.eaId,
      telegram: usr.telegram,
      eloRating: usr.eloRating,
      badge: usr.badge,
      isReadyNow: Boolean(usr.isReadyNow),
      playoffSeedLabel: null,
      avatarColor: usr.avatarColor,
      club: null,
    };
  };

  const gameRows = db
    .prepare(
      `
      SELECT g.*
      FROM match_games g
      JOIN matches m ON m.id = g.match_id
      WHERE m.tournament_id = ?
      ORDER BY g.game_number ASC
    `
    )
    .all(tournamentId);

  const gamesByMatchId = new Map<string, MatchGame[]>();
  for (const gr of gameRows) {
    const mId = String(gr.match_id);
    if (!gamesByMatchId.has(mId)) gamesByMatchId.set(mId, []);
    gamesByMatchId.get(mId)!.push(mapMatchGameRow(gr));
  }

  const rows = db
    .prepare(
      `
      SELECT * FROM matches
      WHERE tournament_id = ?
      ORDER BY stage ASC, group_name ASC, round_number ASC, match_order ASC
    `
    )
    .all(tournamentId);

  return rows.map((r) => {
    const mId = String(r.id);
    const p1Id = r.player1_id ? String(r.player1_id) : null;
    const p2Id = r.player2_id ? String(r.player2_id) : null;
    let parsedVerdict: AiArbiterVerdict | null = null;
    if (r.ai_arbiter_verdict_json) {
      try {
        parsedVerdict = JSON.parse(
          String(r.ai_arbiter_verdict_json)
        ) as AiArbiterVerdict;
      } catch {
        parsedVerdict = null;
      }
    }

    return {
      id: mId,
      tournamentId: String(r.tournament_id),
      stage: String(r.stage) as MatchStage,
      groupName: r.group_name ? String(r.group_name) : null,
      roundNumber: Number(r.round_number),
      playoffRound: r.playoff_round
        ? (String(r.playoff_round) as PlayoffRound)
        : null,
      matchOrder: Number(r.match_order),
      seriesFormat: String(r.series_format || 'BO1') as SeriesFormat,
      player1Id: p1Id,
      player2Id: p2Id,
      score1: r.score1 !== null ? Number(r.score1) : null,
      score2: r.score2 !== null ? Number(r.score2) : null,
      penalties1: r.penalties1 !== null ? Number(r.penalties1) : null,
      penalties2: r.penalties2 !== null ? Number(r.penalties2) : null,
      winnerId: r.winner_id ? String(r.winner_id) : null,
      status: String(r.status) as MatchStatus,
      submittedById: r.submitted_by_id ? String(r.submitted_by_id) : null,
      autoConfirmAt: r.auto_confirm_at ? String(r.auto_confirm_at) : null,
      proofImageUrl: r.proof_image_url ? String(r.proof_image_url) : null,
      aiVerificationStatus: String(
        r.ai_verification_status || 'NONE'
      ) as AiVerificationStatus,
      aiConfidence: r.ai_confidence !== null ? Number(r.ai_confidence) : null,
      aiSummaryJson: r.ai_summary_json ? String(r.ai_summary_json) : null,
      disputeReason: r.dispute_reason ? String(r.dispute_reason) : null,
      disputeImageUrl: r.dispute_image_url ? String(r.dispute_image_url) : null,
      aiArbiterVerdict: parsedVerdict,
      adminNote: r.admin_note ? String(r.admin_note) : null,
      p1CheckedInAt: r.p1_checked_in_at ? String(r.p1_checked_in_at) : null,
      p2CheckedInAt: r.p2_checked_in_at ? String(r.p2_checked_in_at) : null,
      nextMatchId: r.next_match_id ? String(r.next_match_id) : null,
      nextMatchSlot:
        r.next_match_slot !== null ? (Number(r.next_match_slot) as 1 | 2) : null,
      loserNextMatchId: r.loser_next_match_id
        ? String(r.loser_next_match_id)
        : null,
      loserNextMatchSlot:
        r.loser_next_match_slot !== null
          ? (Number(r.loser_next_match_slot) as 1 | 2)
          : null,
      streamUrl: r.stream_url ? String(r.stream_url) : null,
      updatedAt: String(r.updated_at),
      player1: toPlayerInfo(p1Id),
      player2: toPlayerInfo(p2Id),
      games: gamesByMatchId.get(mId) ?? [],
    };
  });
}

export function getMatchById(
  matchId: string
): (Match & { tournamentSlug: string; tournamentTitle: string }) | null {
  const db = getDb();
  const row = db
    .prepare(
      `
      SELECT m.tournament_id, t.slug AS tournament_slug, t.title AS tournament_title
      FROM matches m
      JOIN tournaments t ON t.id = m.tournament_id
      WHERE m.id = ?
    `
    )
    .get(matchId);
  if (!row) return null;
  const all = getTournamentMatches(String(row.tournament_id));
  const found = all.find((m) => m.id === matchId);
  if (!found) return null;
  return {
    ...found,
    tournamentSlug: String(row.tournament_slug),
    tournamentTitle: String(row.tournament_title),
  };
}

export function computeGroupStandings(
  tournamentId: string
): Record<string, GroupStandingRow[]> {
  const db = getDb();
  const tournament = getTournamentBySlugOrId(tournamentId);
  const participants = getTournamentParticipants(tournamentId);
  const matches = getTournamentMatches(tournamentId).filter(
    (m) => (m.stage === 'GROUP' || m.stage === 'SWISS') && m.status === 'COMPLETED'
  );

  const userAvgXgMap = new Map<string, number>();
  const xgRows = db.prepare('SELECT id, avg_xg FROM users').all();
  for (const xr of xgRows) {
    userAvgXgMap.set(String(xr.id), Number(xr.avg_xg ?? 0));
  }

  const groupedPlayers: Record<string, Participant[]> = {};
  for (const p of participants) {
    const gKey =
      p.groupName || (tournament?.format === 'UCL_SWISS' ? 'SWISS' : null);
    if (!gKey) continue;
    if (!groupedPlayers[gKey]) groupedPlayers[gKey] = [];
    groupedPlayers[gKey].push(p);
  }

  const result: Record<string, GroupStandingRow[]> = {};

  for (const groupName of Object.keys(groupedPlayers).sort()) {
    const groupParticipants = groupedPlayers[groupName];
    const groupMatches = matches.filter(
      (m) => (m.groupName || (m.stage === 'SWISS' ? 'SWISS' : '')) === groupName
    );

    const statsMap = new Map<string, GroupStandingRow>();
    for (const p of groupParticipants) {
      statsMap.set(p.userId, {
        userId: p.userId,
        nickname: p.nickname,
        city: p.city,
        platform: p.platform,
        eaId: p.eaId,
        eloRating: p.eloRating,
        badge: p.badge,
        isReadyNow: p.isReadyNow,
        avgXg: userAvgXgMap.get(p.userId) ?? 0,
        avatarColor: p.avatarColor,
        seedPot: p.seedPot,
        club: p.club,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        gf: 0,
        ga: 0,
        gd: 0,
        points: 0,
        rank: 1,
        qualifies: false,
      });
    }

    for (const m of groupMatches) {
      if (
        !m.player1Id ||
        !m.player2Id ||
        m.score1 === null ||
        m.score2 === null
      )
        continue;
      const r1 = statsMap.get(m.player1Id);
      const r2 = statsMap.get(m.player2Id);
      if (!r1 || !r2) continue;

      r1.played += 1;
      r2.played += 1;
      r1.gf += m.score1;
      r1.ga += m.score2;
      r2.gf += m.score2;
      r2.ga += m.score1;

      if (m.score1 > m.score2) {
        r1.won += 1;
        r1.points += 3;
        r2.lost += 1;
      } else if (m.score2 > m.score1) {
        r2.won += 1;
        r2.points += 3;
        r1.lost += 1;
      } else {
        r1.drawn += 1;
        r2.drawn += 1;
        r1.points += 1;
        r2.points += 1;
      }
      r1.gd = r1.gf - r1.ga;
      r2.gd = r2.gf - r2.ga;
    }

    // Офіційний багатосторонній тай-брейк (міні-таблиця очних зустрічей)
    // Застосовується ТІЛЬКИ якщо кожна пара гравців із нічийного блоку вже зіграла між собою!
    const byPoints = new Map<number, Set<string>>();
    for (const r of statsMap.values()) {
      if (!byPoints.has(r.points)) byPoints.set(r.points, new Set());
      byPoints.get(r.points)!.add(r.userId);
    }

    const miniTableStats = new Map<
      string,
      { pts: number; gd: number; gf: number }
    >();
    const validMiniTies = new Set<number>();
    for (const [ptsVal, tiedSet] of byPoints.entries()) {
      if (tiedSet.size < 2) continue;
      const playedPairs = new Set<string>();
      for (const uidItem of tiedSet) {
        miniTableStats.set(`${ptsVal}:${uidItem}`, { pts: 0, gd: 0, gf: 0 });
      }
      for (const m of groupMatches) {
        if (
          !m.player1Id ||
          !m.player2Id ||
          m.score1 === null ||
          m.score2 === null
        ) {
          continue;
        }
        if (tiedSet.has(m.player1Id) && tiedSet.has(m.player2Id)) {
          const pairKey =
            m.player1Id < m.player2Id
              ? `${m.player1Id}:${m.player2Id}`
              : `${m.player2Id}:${m.player1Id}`;
          playedPairs.add(pairKey);
          const sA = miniTableStats.get(`${ptsVal}:${m.player1Id}`)!;
          const sB = miniTableStats.get(`${ptsVal}:${m.player2Id}`)!;
          sA.gf += m.score1;
          sB.gf += m.score2;
          sA.gd += m.score1 - m.score2;
          sB.gd += m.score2 - m.score1;
          if (m.score1 > m.score2) {
            sA.pts += 3;
          } else if (m.score2 > m.score1) {
            sB.pts += 3;
          } else {
            sA.pts += 1;
            sB.pts += 1;
          }
        }
      }
      const requiredPairs = (tiedSet.size * (tiedSet.size - 1)) / 2;
      if (playedPairs.size >= requiredPairs) {
        validMiniTies.add(ptsVal);
      }
    }

    const sorted = Array.from(statsMap.values()).sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (validMiniTies.has(a.points)) {
        const miniA = miniTableStats.get(`${a.points}:${a.userId}`);
        const miniB = miniTableStats.get(`${b.points}:${b.userId}`);
        if (miniA && miniB) {
          if (miniB.pts !== miniA.pts) return miniB.pts - miniA.pts;
          if (miniB.gd !== miniA.gd) return miniB.gd - miniA.gd;
          if (miniB.gf !== miniA.gf) return miniB.gf - miniA.gf;
        }
      }
      if (b.gd !== a.gd) return b.gd - a.gd;
      if (b.gf !== a.gf) return b.gf - a.gf;
      if (b.eloRating !== a.eloRating) return b.eloRating - a.eloRating;
      return (a.seedPot ?? 4) - (b.seedPot ?? 4);
    });

    const directCut =
      groupName === 'SWISS' ? (tournament?.qualifiersCount ?? 8) : 2;

    sorted.forEach((row, index) => {
      row.rank = index + 1;
      row.qualifies = index < directCut;
      if (groupName === 'SWISS') {
        row.qualificationTier =
          index < directCut
            ? 'DIRECT'
            : index < directCut * 2
              ? 'PLAY_IN'
              : 'OUT';
      } else {
        row.qualificationTier = index < 2 ? 'DIRECT' : 'OUT';
      }
    });

    result[groupName] = sorted;
  }

  return result;
}

export function getLeaderboard(): User[] {
  const db = getDb();
  const readyMap = getActiveReadyMap();
  const rows = db
    .prepare(
      `
      SELECT * FROM users
      WHERE role = 'PLAYER'
      ORDER BY
        qualified_annual DESC,
        season_points DESC,
        elo_rating DESC,
        tournaments_won DESC,
        wins DESC,
        (goals_for - goals_against) DESC
    `
    )
    .all();
  return rows.map((r) => mapUserRow(r, readyMap));
}

export function getEaComplianceSummary(calendarYear = 2026): EaComplianceSummary {
  const db = getDb();
  const row = db
    .prepare(
      `
      SELECT
        COALESCE(SUM(prize_pool_uah), 0) AS total_uah,
        COUNT(*) AS cnt
      FROM tournaments
      WHERE season_year = ?
    `
    )
    .get(calendarYear) as { total_uah: number; cnt: number };

  const totalPrizeUah = Number(row?.total_uah ?? 0);
  const totalPrizeUsd =
    Math.round((totalPrizeUah / UAH_PER_USD_RATE) * 100) / 100;
  const remainingUah = Math.max(0, EA_ANNUAL_PRIZE_CAP_UAH - totalPrizeUah);
  const remainingUsd =
    Math.round((remainingUah / UAH_PER_USD_RATE) * 100) / 100;
  const usagePercent = Math.min(
    100,
    Math.round((totalPrizeUsd / EA_ANNUAL_PRIZE_CAP_USD) * 1000) / 10
  );

  return {
    calendarYear,
    totalPrizeUah,
    totalPrizeUsd,
    limitUsd: EA_ANNUAL_PRIZE_CAP_USD,
    limitUah: EA_ANNUAL_PRIZE_CAP_UAH,
    remainingUsd,
    remainingUah,
    usagePercent,
    exchangeRateUahPerUsd: UAH_PER_USD_RATE,
    maxEntryFeeUsd: EA_MAX_ENTRY_FEE_USD,
    maxEntryFeeUah: EA_MAX_ENTRY_FEE_UAH,
    isCompliant: totalPrizeUsd <= EA_ANNUAL_PRIZE_CAP_USD,
    tournamentsCount: Number(row?.cnt ?? 0),
  };
}

export function getPendingAndDisputedMatches(): Match[] {
  const db = getDb();
  const rows = db
    .prepare(
      `
      SELECT m.*, t.title AS tournament_title, t.slug AS tournament_slug
      FROM matches m
      JOIN tournaments t ON t.id = m.tournament_id
      WHERE m.status IN ('DISPUTED', 'PENDING_CONFIRM')
      ORDER BY
        CASE m.status WHEN 'DISPUTED' THEN 0 ELSE 1 END ASC,
        m.updated_at DESC
    `
    )
    .all();

  const result: Match[] = [];
  const cachedByTournament = new Map<string, Map<string, Match>>();

  for (const r of rows) {
    const tId = String(r.tournament_id);
    if (!cachedByTournament.has(tId)) {
      const tMatches = getTournamentMatches(tId);
      cachedByTournament.set(
        tId,
        new Map(tMatches.map((tm) => [tm.id, tm]))
      );
    }
    const hydrated = cachedByTournament.get(tId)?.get(String(r.id));
    if (hydrated) {
      result.push({
        ...hydrated,
        tournamentTitle: String(r.tournament_title),
        tournamentSlug: String(r.tournament_slug),
      });
    }
  }
  return result;
}

export function getRecentTickerMatches(
  limit = 6
): Array<Match & { tournamentSlug: string; tournamentTitle: string }> {
  const db = getDb();
  const rows = db
    .prepare(
      `
      SELECT m.id, m.tournament_id, t.slug AS tournament_slug, t.title AS tournament_title
      FROM matches m
      JOIN tournaments t ON t.id = m.tournament_id
      WHERE m.player1_id IS NOT NULL AND m.player2_id IS NOT NULL
      ORDER BY
        CASE m.status
          WHEN 'DISPUTED' THEN 0
          WHEN 'PENDING_CONFIRM' THEN 1
          WHEN 'SCHEDULED' THEN 2
          ELSE 3
        END ASC,
        CASE m.stage WHEN 'PLAYOFF' THEN 0 ELSE 1 END ASC,
        m.round_number DESC
      LIMIT ?
    `
    )
    .all(limit);

  const cache = new Map<string, Map<string, Match>>();
  const out: Array<Match & { tournamentSlug: string; tournamentTitle: string }> =
    [];

  for (const r of rows) {
    const tId = String(r.tournament_id);
    if (!cache.has(tId)) {
      cache.set(
        tId,
        new Map(getTournamentMatches(tId).map((tm) => [tm.id, tm]))
      );
    }
    const found = cache.get(tId)?.get(String(r.id));
    if (found) {
      out.push({
        ...found,
        tournamentSlug: String(r.tournament_slug),
        tournamentTitle: String(r.tournament_title),
      });
    }
  }
  return out;
}

export function registerPlayerForTournament(
  tournamentId: string,
  userId: string,
  preferredSlotNumber?: number | null
): Participant {
  const db = getDb();
  const created = runInTransaction(db, () => {
    const tournament = getTournamentBySlugOrId(tournamentId);
    if (!tournament) {
      throw new Error('Турнір не знайдено.');
    }
    if (tournament.status !== 'REGISTRATION') {
      throw new Error('Реєстрацію на цей турнір вже закрито.');
    }

    const existing = db
      .prepare(
        'SELECT id FROM participants WHERE tournament_id = ? AND user_id = ?'
      )
      .get(tournament.id, userId);
    if (existing) {
      throw new Error('Ви вже зайняли місце на трибуні цього турніру.');
    }

    const occupiedRows = db
      .prepare('SELECT slot_number FROM participants WHERE tournament_id = ?')
      .all(tournament.id);
    if (occupiedRows.length >= tournament.maxPlayers) {
      throw new Error('Усі крісла на трибуні цього турніру вже зайняті.');
    }

    if (tournament.cupType === 'ANNUAL') {
      const userRow = db
        .prepare('SELECT qualified_annual FROM users WHERE id = ?')
        .get(userId) as { qualified_annual: number } | undefined;
      const leaderboard = getLeaderboard();
      const top32Ids = new Set(leaderboard.slice(0, 32).map((u) => u.id));
      const isEligible =
        Boolean(Number(userRow?.qualified_annual)) || top32Ids.has(userId);
      if (!isEligible) {
        throw new Error(
          'У Підсумковий Кубок Сезону потрапляють Чемпіони Місячних Кубків та ТОП-32 гравці рейтингу України.'
        );
      }
    }

    const occupiedSet = new Set(occupiedRows.map((r) => Number(r.slot_number)));
    let chosenSlot = 1;
    if (
      preferredSlotNumber &&
      Number.isInteger(preferredSlotNumber) &&
      preferredSlotNumber >= 1 &&
      preferredSlotNumber <= tournament.maxPlayers &&
      !occupiedSet.has(preferredSlotNumber)
    ) {
      chosenSlot = preferredSlotNumber;
    } else {
      while (
        occupiedSet.has(chosenSlot) &&
        chosenSlot <= tournament.maxPlayers
      ) {
        chosenSlot += 1;
      }
    }

    const id = uid('prt');
    const userDonor = db
      .prepare('SELECT total_donated_kopiyky FROM users WHERE id = ?')
      .get(userId) as { total_donated_kopiyky: number } | undefined;
    const paymentStatus =
      Number(userDonor?.total_donated_kopiyky ?? 0) > 0
        ? 'VERIFIED_MONO'
        : tournament.entryFeeUah > 0
          ? 'PAID'
          : 'FREE';

    db.prepare(
      `
      INSERT INTO participants (
        id, tournament_id, user_id, slot_number, seed_pot, assigned_club_id,
        group_name, playoff_seed_label, payment_status, registered_at
      ) VALUES (?, ?, ?, ?, NULL, NULL, NULL, NULL, ?, ?)
    `
    ).run(
      id,
      tournament.id,
      userId,
      chosenSlot,
      paymentStatus,
      new Date().toISOString()
    );

    const all = getTournamentParticipants(tournament.id);
    const found = all.find((p) => p.userId === userId);
    if (!found) throw new Error('Помилка бронювання слоту.');
    return found;
  });

  emitRealtimeEvent('tournament:update', {
    tournamentId: created.tournamentId,
    data: { action: 'slot_claimed', slotNumber: created.slotNumber },
  });
  return created;
}

export function fillTournamentWithDemoPlayers(tournamentId: string): number {
  const db = getDb();
  const addedCount = runInTransaction(db, () => {
    const tournament = getTournamentBySlugOrId(tournamentId);
    if (!tournament) throw new Error('Турнір не знайдено.');
    if (tournament.status !== 'REGISTRATION') {
      throw new Error('Додавати гравців можна лише на етапі реєстрації.');
    }

    const existingParticipants = getTournamentParticipants(tournament.id);
    const registeredIds = new Set(existingParticipants.map((p) => p.userId));
    const occupiedSlots = new Set(
      existingParticipants.map((p) => p.slotNumber)
    );
    let needed = tournament.maxPlayers - existingParticipants.length;
    if (needed <= 0) return 0;

    const nextFreeSlot = () => {
      let s = 1;
      while (occupiedSlots.has(s)) s += 1;
      occupiedSlots.add(s);
      return s;
    };

    const availablePlayers = db
      .prepare(
        "SELECT id FROM users WHERE role = 'PLAYER' ORDER BY elo_rating DESC, season_points DESC"
      )
      .all()
      .map((r) => String(r.id))
      .filter((id) => !registeredIds.has(id));

    const now = new Date().toISOString();
    const insertPart = db.prepare(`
      INSERT INTO participants (
        id, tournament_id, user_id, slot_number, seed_pot, assigned_club_id,
        group_name, playoff_seed_label, payment_status, registered_at
      ) VALUES (?, ?, ?, ?, NULL, NULL, NULL, NULL, ?, ?)
    `);

    let added = 0;
    const paymentStatus = tournament.entryFeeUah > 0 ? 'PAID' : 'FREE';

    for (const userId of availablePlayers) {
      if (needed <= 0) break;
      insertPart.run(
        uid('prt'),
        tournament.id,
        userId,
        nextFreeSlot(),
        paymentStatus,
        now
      );
      needed -= 1;
      added += 1;
    }

    const extraNickPrefixes = [
      'Halych_10',
      'Azov_Press',
      'Desna_Pro',
      'Slobozhan_9',
      'Tavria_King',
      'Kremenchuk_FC',
      'BilaTserkva_7',
      'Zhytomyr_Ace',
      'Sumy_Sniper',
      'Kropyv_Star',
      'Khmel_Maestro',
      'Chernihiv_11',
      'Mariupol_Pride',
      'KryvyiRih_FC',
      'Uman_Striker',
      'Mukachevo_Pro',
      'Brovary_Elite',
      'Irpin_Dynamo',
    ];
    const defaultPass = hashPassword('player123');
    const platforms: PlatformType[] = ['PS5', 'PC', 'XBOX'];
    const colors = ['#00F59B', '#38BDF8', '#F5C451', '#F43F5E', '#A78BFA'];

    let idx = 0;
    while (needed > 0) {
      const baseNick =
        extraNickPrefixes[idx % extraNickPrefixes.length] +
        `_${Math.floor(10 + Math.random() * 89)}`;
      const newUserId = uid('usr');
      const city = UKRAINIAN_CITIES[idx % UKRAINIAN_CITIES.length];
      const platform = platforms[idx % platforms.length];
      const color = colors[idx % colors.length];

      db.prepare(
        `
        INSERT INTO users (
          id, nickname, full_name, email, password_hash, city, platform, ea_id, telegram,
          role, badge, elo_rating, season_points, wins, draws, losses, goals_for, goals_against,
          tournaments_won, qualified_annual, avatar_color, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PLAYER', 'NONE', ?, ?, 3, 1, 3, 11, 11, 0, 0, ?, ?)
      `
      ).run(
        newUserId,
        baseNick,
        `Гравець ${baseNick}`,
        `${newUserId}@cyberliga.ua`,
        defaultPass,
        city,
        platform,
        baseNick,
        `@${baseNick.toLowerCase()}`,
        1180 + ((idx * 19) % 160),
        80 + ((idx * 7) % 90),
        color,
        now
      );

      insertPart.run(
        uid('prt'),
        tournament.id,
        newUserId,
        nextFreeSlot(),
        paymentStatus,
        now
      );
      needed -= 1;
      added += 1;
      idx += 1;
    }

    return added;
  });

  emitRealtimeEvent('tournament:update', { tournamentId });
  return addedCount;
}

export function runClubDraft(tournamentId: string): Participant[] {
  const db = getDb();
  const res = runInTransaction(db, () => {
    const tournament = getTournamentBySlugOrId(tournamentId);
    if (!tournament) throw new Error('Турнір не знайдено.');
    if (tournament.gameMode !== 'KICKOFF_CLUB_DRAFT') {
      throw new Error(
        'Жеребкування клубів доступне лише для турнірів у режимі Kick-Off / Online Friendlies.'
      );
    }
    if (tournament.status === 'PLAYOFF' || tournament.status === 'COMPLETED') {
      throw new Error(
        'Неможливо пережеребкувати клуби під час Плей-офф або після завершення турніру.'
      );
    }

    const participants = getTournamentParticipants(tournament.id);
    if (participants.length < 4) {
      throw new Error(
        'Для жеребкування клубів потрібно щонайменше 4 учасники.'
      );
    }

    const pool = getClubsForPool(tournament.clubPool, participants.length);
    const shuffledClubs = shuffleCrypto(pool);

    const updateStmt = db.prepare(
      'UPDATE participants SET assigned_club_id = ? WHERE id = ?'
    );
    participants.forEach((p, idx) => {
      const club = shuffledClubs[idx % shuffledClubs.length];
      updateStmt.run(club.id, p.id);
    });

    if (tournament.status === 'REGISTRATION') {
      db.prepare("UPDATE tournaments SET status = 'CLUB_DRAW' WHERE id = ?").run(
        tournament.id
      );
    }

    return getTournamentParticipants(tournament.id);
  });

  emitRealtimeEvent('tournament:update', { tournamentId });
  return res;
}

/**
 * Balanced group sizes for ANY N >= 4 (4s and 3s, or 5 when N=5).
 * Eliminates the old N % 4 === 0 restriction!
 */
export function partitionBalancedGroups(n: number): number[] {
  if (n < 4) throw new Error('Мінімум 4 учасники для групового етапу.');
  if (n === 5) return [5];
  const numGroups = Math.ceil(n / 4);
  const base = Math.floor(n / numGroups);
  const rem = n % numGroups;
  const sizes: number[] = [];
  for (let i = 0; i < numGroups; i++) {
    sizes.push(i < rem ? base + 1 : base);
  }
  return sizes;
}

function generateRoundRobinPairings(
  playerIds: string[],
  twoLegs: boolean
): Array<{ round: number; p1: string; p2: string }> {
  const list = [...playerIds];
  if (list.length % 2 === 1) {
    list.push('__BYE__');
  }
  const m = list.length;
  const roundsSingle = m - 1;
  const half = m / 2;
  const fixtures: Array<{ round: number; p1: string; p2: string }> = [];

  const rot = [...list];
  for (let r = 0; r < roundsSingle; r++) {
    for (let i = 0; i < half; i++) {
      const a = rot[i];
      const b = rot[m - 1 - i];
      if (a !== '__BYE__' && b !== '__BYE__') {
        const swap = r % 2 === 1 && i === 0;
        fixtures.push({
          round: r + 1,
          p1: swap ? b : a,
          p2: swap ? a : b,
        });
      }
    }
    const last = rot.pop()!;
    rot.splice(1, 0, last);
  }

  if (twoLegs) {
    const firstLegCopy = [...fixtures];
    for (const fx of firstLegCopy) {
      fixtures.push({
        round: fx.round + roundsSingle,
        p1: fx.p2,
        p2: fx.p1,
      });
    }
  }

  return fixtures;
}

/**
 * UEFA Champions League Swiss Model Engine:
 * Single League Table ('SWISS'), pairs players with similar points without repeat opponents!
 */
export function runSwissRoundDraw(tournamentId: string): {
  participants: Participant[];
  matchesCreated: number;
  roundNumber: number;
} {
  const db = getDb();
  const out = runInTransaction(db, () => {
    const tournament = getTournamentBySlugOrId(tournamentId);
    if (!tournament) throw new Error('Турнір не знайдено.');
    if (tournament.status === 'PLAYOFF' || tournament.status === 'COMPLETED') {
      throw new Error('Турнір вже у стадії Плей-офф або завершений.');
    }

    const participants = getTournamentParticipants(tournament.id);
    if (participants.length < 4) {
      throw new Error(
        `Для старту Швейцарської Ліги потрібно щонайменше 4 гравці (зараз: ${participants.length}).`
      );
    }

    // Призначаємо єдину таблицю 'SWISS' та посів за ELO
    const byElo = [...participants].sort((a, b) => b.eloRating - a.eloRating);
    const updPart = db.prepare(
      "UPDATE participants SET group_name = 'SWISS', seed_pot = ? WHERE id = ?"
    );
    byElo.forEach((p, i) => {
      updPart.run(Math.min(4, Math.floor((i / byElo.length) * 4) + 1), p.id);
    });

    const existingMatches = getTournamentMatches(tournament.id).filter(
      (m) => m.stage === 'SWISS'
    );
    const unplayedInCurrent = existingMatches.filter(
      (m) => m.status !== 'COMPLETED'
    );
    if (unplayedInCurrent.length > 0) {
      throw new Error(
        `Спочатку завершіть усі матчі поточного туру Швейцарки (залишилось: ${unplayedInCurrent.length}).`
      );
    }

    const maxRoundSoFar = existingMatches.reduce(
      (acc, m) => Math.max(acc, m.roundNumber),
      0
    );
    const nextRound = maxRoundSoFar + 1;
    if (nextRound > tournament.swissRounds) {
      throw new Error(
        `Усі ${tournament.swissRounds} турів Швейцарської Ліги вже зіграні! Час формувати Плей-офф.`
      );
    }

    // Будуємо граф вже зіграних пар (без повторів суперників!)
    const playedPairs = new Set<string>();
    for (const m of existingMatches) {
      if (m.player1Id && m.player2Id) {
        playedPairs.add(`${m.player1Id}:${m.player2Id}`);
        playedPairs.add(`${m.player2Id}:${m.player1Id}`);
      }
    }

    const standings = computeGroupStandings(tournament.id)['SWISS'] ?? [];
    const orderedIds =
      standings.length > 0
        ? standings.map((s) => s.userId)
        : byElo.map((p) => p.userId);

    const unpaired = [...orderedIds];
    const pairs: Array<[string, string]> = [];
    let byeUserId: string | null = null;

    if (unpaired.length % 2 === 1) {
      // Віддаємо технічний BYE гравцю з нижньої частини таблиці
      byeUserId = unpaired.pop()!;
    }

    while (unpaired.length >= 2) {
      const p1 = unpaired.shift()!;
      let partnerIdx = unpaired.findIndex(
        (cand) => !playedPairs.has(`${p1}:${cand}`)
      );
      if (partnerIdx === -1) partnerIdx = 0;
      const [p2] = unpaired.splice(partnerIdx, 1);
      pairs.push(nextRound % 2 === 1 ? [p1, p2] : [p2, p1]);
    }

    const now = new Date().toISOString();
    const insertSwiss = db.prepare(`
      INSERT INTO matches (
        id, tournament_id, stage, group_name, round_number, playoff_round, match_order,
        series_format, player1_id, player2_id, score1, score2, winner_id, status, admin_note, updated_at
      ) VALUES (?, ?, 'SWISS', 'SWISS', ?, NULL, ?, 'BO1', ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    pairs.forEach(([p1, p2], idx) => {
      insertSwiss.run(
        uid('m_sws'),
        tournament.id,
        nextRound,
        idx + 1,
        p1,
        p2,
        null,
        null,
        null,
        'SCHEDULED',
        null,
        now
      );
    });

    if (byeUserId) {
      insertSwiss.run(
        uid('m_sws_bye'),
        tournament.id,
        nextRound,
        pairs.length + 1,
        byeUserId,
        byeUserId,
        3,
        0,
        byeUserId,
        'COMPLETED',
        `Автоматичний BYE (+3 очки у турі ${nextRound})`,
        now
      );
      db.prepare(
        'UPDATE users SET wins = wins + 1, goals_for = goals_for + 3 WHERE id = ?'
      ).run(byeUserId);
    }

    db.prepare("UPDATE tournaments SET status = 'GROUP_STAGE' WHERE id = ?").run(
      tournament.id
    );

    return {
      participants: getTournamentParticipants(tournament.id),
      matchesCreated: pairs.length,
      roundNumber: nextRound,
    };
  });

  emitRealtimeEvent('bracket:update', { tournamentId });
  return out;
}

export function runGroupDraw(tournamentId: string): {
  participants: Participant[];
  matchesCreated: number;
} {
  const tournament = getTournamentBySlugOrId(tournamentId);
  if (!tournament) throw new Error('Турнір не знайдено.');

  if (tournament.format === 'UCL_SWISS') {
    const swissRes = runSwissRoundDraw(tournament.id);
    return {
      participants: swissRes.participants,
      matchesCreated: swissRes.matchesCreated,
    };
  }

  if (tournament.format === 'SINGLE_ELIM') {
    const playoffMatches = generatePlayoffBracket(tournament.id);
    return {
      participants: getTournamentParticipants(tournament.id),
      matchesCreated: playoffMatches.length,
    };
  }

  const db = getDb();
  const res = runInTransaction(db, () => {
    if (tournament.status === 'PLAYOFF' || tournament.status === 'COMPLETED') {
      throw new Error('Турнір вже у стадії Плей-офф або завершений.');
    }

    let participants = getTournamentParticipants(tournament.id);
    if (participants.length < 4) {
      throw new Error(
        `Для групового етапу потрібно щонайменше 4 учасники (зараз: ${participants.length}).`
      );
    }

    if (
      tournament.gameMode === 'KICKOFF_CLUB_DRAFT' &&
      participants.some((p) => !p.assignedClubId)
    ) {
      const pool = getClubsForPool(tournament.clubPool, participants.length);
      const shuffledClubs = shuffleCrypto(pool);
      const updClub = db.prepare(
        'UPDATE participants SET assigned_club_id = ? WHERE id = ?'
      );
      participants.forEach((p, idx) => {
        updClub.run(shuffledClubs[idx % shuffledClubs.length].id, p.id);
      });
      participants = getTournamentParticipants(tournament.id);
    }

    const groupSizes = partitionBalancedGroups(participants.length);
    const numGroups = groupSizes.length;
    const alphabet = 'ABCDEFGHIJKLMNOP';
    const groupLetters = Array.from({ length: numGroups }, (_, i) =>
      alphabet[i] || `G${i + 1}`
    );

    const sortedByStrength = [...participants].sort(
      (a, b) => b.eloRating - a.eloRating || b.seasonPoints - a.seasonPoints
    );

    const updateParticipant = db.prepare(
      'UPDATE participants SET seed_pot = ?, group_name = ? WHERE id = ?'
    );

    const groupsMap: Record<string, Participant[]> = {};
    for (const g of groupLetters) groupsMap[g] = [];

    // Змієподібний посів по кошиках для ідеального балансу груп будь-якого розміру!
    let cursor = 0;
    let pot = 1;
    while (cursor < sortedByStrength.length) {
      const slice = shuffleCrypto(
        sortedByStrength.slice(cursor, cursor + numGroups)
      );
      for (const player of slice) {
        const targetGroup = groupLetters.find(
          (gl, idx) => groupsMap[gl].length < groupSizes[idx]
        );
        if (!targetGroup) break;
        updateParticipant.run(pot, targetGroup, player.id);
        groupsMap[targetGroup].push({
          ...player,
          seedPot: pot,
          groupName: targetGroup,
        });
      }
      cursor += numGroups;
      pot += 1;
    }

    db.prepare('DELETE FROM matches WHERE tournament_id = ?').run(tournament.id);

    const insertMatch = db.prepare(`
      INSERT INTO matches (
        id, tournament_id, stage, group_name, round_number, playoff_round, match_order,
        series_format, player1_id, player2_id, status, updated_at
      ) VALUES (?, ?, 'GROUP', ?, ?, NULL, ?, 'BO1', ?, ?, 'SCHEDULED', ?)
    `);

    const twoLegs = tournament.format === 'GROUPS_2LEGS';
    const now = new Date().toISOString();
    let order = 1;
    let matchesCreated = 0;

    for (const gLetter of groupLetters) {
      const gpIds = groupsMap[gLetter].map((p) => p.userId);
      const fixtures = generateRoundRobinPairings(gpIds, twoLegs);
      for (const fx of fixtures) {
        insertMatch.run(
          uid('m_grp'),
          tournament.id,
          gLetter,
          fx.round,
          order++,
          fx.p1,
          fx.p2,
          now
        );
        matchesCreated += 1;
      }
    }

    db.prepare("UPDATE tournaments SET status = 'GROUP_STAGE' WHERE id = ?").run(
      tournament.id
    );

    return {
      participants: getTournamentParticipants(tournament.id),
      matchesCreated,
    };
  });

  emitRealtimeEvent('bracket:update', { tournamentId: tournament.id });
  return res;
}

export function simulateRemainingGroupMatches(tournamentId: string): number {
  const db = getDb();
  const simulated = runInTransaction(db, () => {
    const tournament = getTournamentBySlugOrId(tournamentId);
    if (!tournament) throw new Error('Турнір не знайдено.');
    if (tournament.status !== 'GROUP_STAGE') {
      throw new Error('Турнір має перебувати на стадії Групового / Swiss етапу.');
    }

    const pendingMatches = db
      .prepare(
        "SELECT id, player1_id, player2_id FROM matches WHERE tournament_id = ? AND stage IN ('GROUP', 'SWISS') AND status != 'COMPLETED'"
      )
      .all(tournament.id);

    const realisticScores: Array<[number, number]> = [
      [3, 1],
      [2, 1],
      [2, 0],
      [1, 1],
      [3, 2],
      [0, 2],
      [1, 2],
      [4, 1],
      [2, 2],
      [1, 0],
    ];

    const upd = db.prepare(`
      UPDATE matches
      SET score1 = ?, score2 = ?, winner_id = ?, status = 'COMPLETED',
          ai_verification_status = 'VERIFIED', ai_confidence = 0.96, updated_at = ?
      WHERE id = ?
    `);

    const now = new Date().toISOString();
    let count = 0;
    for (const m of pendingMatches) {
      const [s1, s2] =
        realisticScores[
          (count + Math.floor(Math.random() * realisticScores.length)) %
            realisticScores.length
        ];
      const p1 = String(m.player1_id);
      const p2 = String(m.player2_id);
      const winner = s1 > s2 ? p1 : s2 > s1 ? p2 : null;
      upd.run(s1, s2, winner, now, String(m.id));
      applyMatchStatsDeltaToUsers(p1, p2, s1, s2, 1, 24);
      count += 1;
    }

    return count;
  });

  emitRealtimeEvent('bracket:update', { tournamentId });
  return simulated;
}

/**
 * Universal Playoff Bracket Generator:
 * Supports UCL_SWISS, SINGLE_ELIM, or ANY number of groups (1, 2, 3, 4, 5, 6, 8...)
 * with automatic seeding labels (A1, C2, #1...) and BYE advancement!
 */
export function generatePlayoffBracket(tournamentId: string): Match[] {
  const db = getDb();
  const matches = runInTransaction(db, () => {
    const tournament = getTournamentBySlugOrId(tournamentId);
    if (!tournament) throw new Error('Турнір не знайдено.');

    const participants = getTournamentParticipants(tournament.id);
    if (participants.length < 2) {
      throw new Error('Недостатньо учасників для Плей-офф.');
    }

    const standings = computeGroupStandings(tournament.id);
    const groupKeys = Object.keys(standings).sort();

    interface SeededQualifier {
      userId: string;
      seedLabel: string;
      ppg: number;
      gd: number;
      gf: number;
      elo: number;
    }

    let qualifiers: SeededQualifier[] = [];

    if (tournament.format === 'SINGLE_ELIM' || groupKeys.length === 0) {
      const sorted = [...participants].sort(
        (a, b) => b.eloRating - a.eloRating || b.seasonPoints - a.seasonPoints
      );
      qualifiers = sorted.map((p, idx) => ({
        userId: p.userId,
        seedLabel: `#${idx + 1}`,
        ppg: 3,
        gd: 0,
        gf: 0,
        elo: p.eloRating,
      }));
    } else if (groupKeys.includes('SWISS')) {
      const swissRows = standings['SWISS'];
      const takeCount = Math.min(
        swissRows.length,
        Math.max(2, tournament.qualifiersCount || 8)
      );
      qualifiers = swissRows.slice(0, takeCount).map((r, idx) => ({
        userId: r.userId,
        seedLabel: `#${idx + 1}`,
        ppg: r.played > 0 ? r.points / r.played : 0,
        gd: r.gd,
        gf: r.gf,
        elo: r.eloRating,
      }));
    } else {
      // Збираємо переможців груп та других призерів для довільної кількості груп (1..16)!
      const winners: SeededQualifier[] = [];
      const runnersUp: SeededQualifier[] = [];
      const thirds: SeededQualifier[] = [];

      for (const g of groupKeys) {
        const gRows = standings[g] ?? [];
        if (gRows[0]) {
          winners.push({
            userId: gRows[0].userId,
            seedLabel: `${g}1`,
            ppg: gRows[0].played > 0 ? gRows[0].points / gRows[0].played : 0,
            gd: gRows[0].gd,
            gf: gRows[0].gf,
            elo: gRows[0].eloRating,
          });
        }
        if (gRows[1]) {
          runnersUp.push({
            userId: gRows[1].userId,
            seedLabel: `${g}2`,
            ppg: gRows[1].played > 0 ? gRows[1].points / gRows[1].played : 0,
            gd: gRows[1].gd,
            gf: gRows[1].gf,
            elo: gRows[1].eloRating,
          });
        }
        if (gRows[2]) {
          thirds.push({
            userId: gRows[2].userId,
            seedLabel: `${g}3`,
            ppg: gRows[2].played > 0 ? gRows[2].points / gRows[2].played : 0,
            gd: gRows[2].gd,
            gf: gRows[2].gf,
            elo: gRows[2].eloRating,
          });
        }
      }

      const sortQual = (a: SeededQualifier, b: SeededQualifier) =>
        b.ppg - a.ppg || b.gd - a.gd || b.gf - a.gf || b.elo - a.elo;

      winners.sort(sortQual);
      runnersUp.sort(sortQual);
      thirds.sort(sortQual);

      const desired =
        groupKeys.length === 1
          ? 2
          : groupKeys.length === 2
            ? 4
            : groupKeys.length <= 5
              ? 8
              : 16;

      qualifiers = [...winners, ...runnersUp, ...thirds].slice(0, desired);
    }

    // Оновлюємо playoff_seed_label у БД
    db.prepare(
      'UPDATE participants SET playoff_seed_label = NULL WHERE tournament_id = ?'
    ).run(tournament.id);
    const updSeed = db.prepare(
      'UPDATE participants SET playoff_seed_label = ? WHERE tournament_id = ? AND user_id = ?'
    );
    for (const q of qualifiers) {
      updSeed.run(q.seedLabel, tournament.id, q.userId);
    }

    db.prepare(
      "DELETE FROM matches WHERE tournament_id = ? AND stage = 'PLAYOFF'"
    ).run(tournament.id);

    const k = qualifiers.length;
    const bracketSize = k <= 2 ? 2 : k <= 4 ? 4 : k <= 8 ? 8 : 16;

    const now = new Date().toISOString();
    const insertPlayoff = db.prepare(`
      INSERT INTO matches (
        id, tournament_id, stage, group_name, round_number, playoff_round, match_order,
        series_format, player1_id, player2_id, winner_id, status,
        next_match_id, next_match_slot, loser_next_match_id, loser_next_match_slot, updated_at
      ) VALUES (?, ?, 'PLAYOFF', NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const seedAt = (oneBased: number) =>
      qualifiers[oneBased - 1]?.userId ?? null;

    // Стандартні олімпійські пари посіву для розмірів 2, 4, 8, 16
    const bracketOrders: Record<number, Array<[number, number]>> = {
      2: [[1, 2]],
      4: [
        [1, 4],
        [2, 3],
      ],
      8: [
        [1, 8],
        [4, 5],
        [2, 7],
        [3, 6],
      ],
      16: [
        [1, 16],
        [8, 9],
        [4, 13],
        [5, 12],
        [2, 15],
        [7, 10],
        [3, 14],
        [6, 11],
      ],
    };

    const totalRounds = Math.log2(bracketSize);
    const finalId = uid('m_fin');
    const thirdId = uid('m_3rd');

    insertPlayoff.run(
      finalId,
      tournament.id,
      totalRounds,
      'FINAL',
      1,
      tournament.finalSeriesFormat,
      bracketSize === 2 ? seedAt(1) : null,
      bracketSize === 2 ? seedAt(2) : null,
      null,
      'SCHEDULED',
      null,
      null,
      null,
      null,
      now
    );

    if (bracketSize >= 4) {
      insertPlayoff.run(
        thirdId,
        tournament.id,
        totalRounds,
        'THIRD',
        1,
        tournament.playoffSeriesFormat,
        null,
        null,
        null,
        'SCHEDULED',
        null,
        null,
        null,
        null,
        now
      );
    }

    let sfIds: string[] = [];
    if (bracketSize >= 4) {
      sfIds = [uid('m_sf'), uid('m_sf')];
      sfIds.forEach((sfId, idx) => {
        const isFirstRound = bracketSize === 4;
        const pair = bracketOrders[4][idx];
        insertPlayoff.run(
          sfId,
          tournament.id,
          totalRounds - 1,
          'SF',
          idx + 1,
          tournament.playoffSeriesFormat,
          isFirstRound ? seedAt(pair[0]) : null,
          isFirstRound ? seedAt(pair[1]) : null,
          null,
          'SCHEDULED',
          finalId,
          idx + 1,
          thirdId,
          idx + 1,
          now
        );
      });
    }

    let qfIds: string[] = [];
    if (bracketSize >= 8) {
      qfIds = [uid('m_qf'), uid('m_qf'), uid('m_qf'), uid('m_qf')];
      qfIds.forEach((qfId, idx) => {
        const isFirstRound = bracketSize === 8;
        const pair = bracketOrders[8][idx];
        const p1 = isFirstRound ? seedAt(pair[0]) : null;
        const p2 = isFirstRound ? seedAt(pair[1]) : null;
        const targetSf = idx < 2 ? sfIds[0] : sfIds[1];
        const targetSlot = (idx % 2 === 0 ? 1 : 2) as 1 | 2;
        const isBye = isFirstRound && Boolean(p1) && !p2;

        insertPlayoff.run(
          qfId,
          tournament.id,
          totalRounds - 2,
          'QF',
          idx + 1,
          tournament.playoffSeriesFormat,
          p1,
          p2,
          isBye ? p1 : null,
          isBye ? 'COMPLETED' : 'SCHEDULED',
          targetSf,
          targetSlot,
          null,
          null,
          now
        );

        if (isBye && p1) {
          const slotCol = targetSlot === 1 ? 'player1_id' : 'player2_id';
          db.prepare(`UPDATE matches SET ${slotCol} = ? WHERE id = ?`).run(
            p1,
            targetSf
          );
        }
      });
    }

    if (bracketSize === 16) {
      bracketOrders[16].forEach((pair, idx) => {
        const p1 = seedAt(pair[0]);
        const p2 = seedAt(pair[1]);
        const targetQf = qfIds[Math.floor(idx / 2)];
        const targetSlot = (idx % 2 === 0 ? 1 : 2) as 1 | 2;
        const isBye = Boolean(p1) && !p2;

        insertPlayoff.run(
          uid('m_r16'),
          tournament.id,
          1,
          'R16',
          idx + 1,
          tournament.playoffSeriesFormat,
          p1,
          p2,
          isBye ? p1 : null,
          isBye ? 'COMPLETED' : 'SCHEDULED',
          targetQf,
          targetSlot,
          null,
          null,
          now
        );

        if (isBye && p1) {
          const slotCol = targetSlot === 1 ? 'player1_id' : 'player2_id';
          db.prepare(`UPDATE matches SET ${slotCol} = ? WHERE id = ?`).run(
            p1,
            targetQf
          );
        }
      });
    }

    db.prepare("UPDATE tournaments SET status = 'PLAYOFF' WHERE id = ?").run(
      tournament.id
    );

    return getTournamentMatches(tournament.id).filter(
      (m) => m.stage === 'PLAYOFF'
    );
  });

  emitRealtimeEvent('bracket:update', { tournamentId });
  return matches;
}

function advancePlayoffWinnerAndLoser(
  matchRow: Record<string, unknown>,
  winnerId: string | null,
  loserId: string | null
) {
  const db = getDb();
  const now = new Date().toISOString();

  if (winnerId && matchRow.next_match_id && matchRow.next_match_slot) {
    const slotCol =
      Number(matchRow.next_match_slot) === 1 ? 'player1_id' : 'player2_id';
    db.prepare(
      `UPDATE matches SET ${slotCol} = ?, updated_at = ? WHERE id = ?`
    ).run(winnerId, now, String(matchRow.next_match_id));
  }

  if (
    loserId &&
    matchRow.loser_next_match_id &&
    matchRow.loser_next_match_slot
  ) {
    const loserCol =
      Number(matchRow.loser_next_match_slot) === 1
        ? 'player1_id'
        : 'player2_id';
    db.prepare(
      `UPDATE matches SET ${loserCol} = ?, updated_at = ? WHERE id = ?`
    ).run(loserId, now, String(matchRow.loser_next_match_id));
  }
}

function applyMatchStatsDeltaToUsers(
  p1Id: string,
  p2Id: string,
  score1: number,
  score2: number,
  direction: 1 | -1,
  kFactor = 24,
  actualGoals1 = score1,
  actualGoals2 = score2
): number {
  const db = getDb();
  const p1W = (score1 > score2 ? 1 : 0) * direction;
  const p1D = (score1 === score2 ? 1 : 0) * direction;
  const p1L = (score1 < score2 ? 1 : 0) * direction;

  const p2W = (score2 > score1 ? 1 : 0) * direction;
  const p2D = (score1 === score2 ? 1 : 0) * direction;
  const p2L = (score2 < score1 ? 1 : 0) * direction;

  const u1 = db
    .prepare('SELECT elo_rating FROM users WHERE id = ?')
    .get(p1Id) as { elo_rating: number } | undefined;
  const u2 = db
    .prepare('SELECT elo_rating FROM users WHERE id = ?')
    .get(p2Id) as { elo_rating: number } | undefined;

  const elo1 = Number(u1?.elo_rating ?? 1200);
  const elo2 = Number(u2?.elo_rating ?? 1200);
  const expected1 = 1 / (1 + Math.pow(10, (elo2 - elo1) / 400));
  const actual1 = score1 > score2 ? 1 : score1 < score2 ? 0 : 0.5;
  const delta1 = Math.round(kFactor * (actual1 - expected1)) * direction;
  const delta2 = -delta1;

  const updUser = db.prepare(`
    UPDATE users
    SET wins = MAX(0, wins + ?),
        draws = MAX(0, draws + ?),
        losses = MAX(0, losses + ?),
        goals_for = MAX(0, goals_for + ?),
        goals_against = MAX(0, goals_against + ?),
        elo_rating = MAX(900, elo_rating + ?)
    WHERE id = ?
  `);

  updUser.run(
    p1W,
    p1D,
    p1L,
    actualGoals1 * direction,
    actualGoals2 * direction,
    delta1,
    p1Id
  );
  updUser.run(
    p2W,
    p2D,
    p2L,
    actualGoals2 * direction,
    actualGoals1 * direction,
    delta2,
    p2Id
  );
  return delta1;
}

function updateUserTelemetryAverage(
  userId: string,
  xg?: number | null,
  possession?: number | null,
  passAcc?: number | null
) {
  if (xg == null && possession == null && passAcc == null) return;
  const db = getDb();
  const row = db
    .prepare(
      'SELECT telemetry_games, avg_xg, avg_possession, avg_pass_acc FROM users WHERE id = ?'
    )
    .get(userId);
  if (!row) return;
  const n = Number(row.telemetry_games ?? 0);
  const nextN = n + 1;
  const nextXg =
    xg != null
      ? Number(((Number(row.avg_xg) * n + xg) / nextN).toFixed(2))
      : Number(row.avg_xg);
  const nextPoss =
    possession != null
      ? Math.round((Number(row.avg_possession) * n + possession) / nextN)
      : Number(row.avg_possession);
  const nextPass =
    passAcc != null
      ? Math.round((Number(row.avg_pass_acc) * n + passAcc) / nextN)
      : Number(row.avg_pass_acc);

  db.prepare(
    'UPDATE users SET telemetry_games = ?, avg_xg = ?, avg_possession = ?, avg_pass_acc = ? WHERE id = ?'
  ).run(nextN, nextXg, nextPoss, nextPass, userId);
}

function computeWinnerAndLoser(
  stage: string,
  p1Id: string,
  p2Id: string,
  score1: number,
  score2: number,
  pen1: number | null,
  pen2: number | null
): { winnerId: string | null; loserId: string | null } {
  if (score1 > score2) return { winnerId: p1Id, loserId: p2Id };
  if (score2 > score1) return { winnerId: p2Id, loserId: p1Id };

  if (stage === 'PLAYOFF') {
    if (pen1 === null || pen2 === null || pen1 === pen2) {
      throw new Error(
        'У матчі Плей-офф за нічийного рахунку необхідно вказати результат серії пенальті.'
      );
    }
    return pen1 > pen2
      ? { winnerId: p1Id, loserId: p2Id }
      : { winnerId: p2Id, loserId: p1Id };
  }

  return { winnerId: null, loserId: null };
}

export interface SubmitTelemetryInput {
  p1Xg?: number | null;
  p2Xg?: number | null;
  p1Shots?: number | null;
  p2Shots?: number | null;
  p1Possession?: number | null;
  p2Possession?: number | null;
  p1PassAcc?: number | null;
  p2PassAcc?: number | null;
  p1RedCards?: number;
  p2RedCards?: number;
  aiConfidence?: number | null;
  aiVerificationStatus?: AiVerificationStatus;
  aiSummaryJson?: string | null;
}

export function submitMatchResult(params: {
  matchId: string;
  actor: User;
  score1: number;
  score2: number;
  penalties1?: number | null;
  penalties2?: number | null;
  gameNumber?: number;
  proofImageUrl?: string | null;
  adminNote?: string | null;
  instantConfirm?: boolean;
  isTechnicalForfeit?: boolean;
  telemetry?: SubmitTelemetryInput;
}) {
  const db = getDb();
  const {
    matchId,
    actor,
    score1,
    score2,
    penalties1 = null,
    penalties2 = null,
    gameNumber = 1,
    proofImageUrl = null,
    adminNote = null,
    instantConfirm = false,
    isTechnicalForfeit = false,
    telemetry,
  } = params;

  if (
    !Number.isInteger(score1) ||
    !Number.isInteger(score2) ||
    score1 < 0 ||
    score2 < 0 ||
    score1 > 30 ||
    score2 > 30
  ) {
    throw new Error('Некоректний рахунок матчу (допустимо від 0 до 30).');
  }

  // Зберігаємо зображення доказу на диск та перевіряємо SHA-256 анти-чіт унікальність
  let storedProofUrl: string | null = null;
  let storedProofSha256: string | null = null;
  if (proofImageUrl && proofImageUrl.trim()) {
    const saved = saveUploadedImage(proofImageUrl, 'matches');
    storedProofUrl = saved.publicUrl;
    storedProofSha256 = saved.sha256;

    const duplicateGame = db
      .prepare(
        'SELECT match_id FROM match_games WHERE proof_image_sha256 = ? AND match_id != ? LIMIT 1'
      )
      .get(storedProofSha256, matchId);
    if (duplicateGame) {
      throw new Error(
        'Анти-чіт AI Auto-VAR: цей скріншот вже використовувався в іншому матчі платформи!'
      );
    }
  }

  const notifyMeta = runInTransaction(db, () => {
    const row = db
      .prepare('SELECT * FROM matches WHERE id = ?')
      .get(matchId);
    if (!row) throw new Error('Матч не знайдено.');

    const tournamentId = String(row.tournament_id);
    const trn = getTournamentBySlugOrId(tournamentId);
    const p1Id = row.player1_id ? String(row.player1_id) : null;
    const p2Id = row.player2_id ? String(row.player2_id) : null;
    if (!p1Id || !p2Id) {
      throw new Error('Обидва суперники матчу ще не визначені.');
    }

    const isAdmin = isPrivilegedRole(actor.role);
    const isPlayerInMatch = actor.id === p1Id || actor.id === p2Id;
    if (!isAdmin && !isPlayerInMatch) {
      throw new Error('Ви не є учасником цього матчу або арбітром турніру.');
    }

    const stage = String(row.stage);
    const seriesFmt = String(row.series_format || 'BO1') as SeriesFormat;
    const now = new Date().toISOString();

    // Зберігаємо гру у match_games
    const gameWinner =
      score1 > score2
        ? p1Id
        : score2 > score1
          ? p2Id
          : penalties1 !== null && penalties2 !== null && penalties1 !== penalties2
            ? penalties1 > penalties2
              ? p1Id
              : p2Id
            : null;

    db.prepare('DELETE FROM match_games WHERE match_id = ? AND game_number = ?').run(
      matchId,
      gameNumber
    );
    db.prepare(
      `
      INSERT INTO match_games (
        id, match_id, game_number, p1_goals, p2_goals, p1_penalties, p2_penalties,
        winner_id, submitted_by_id, proof_image_path, proof_image_sha256,
        p1_xg, p2_xg, p1_shots, p2_shots, p1_possession, p2_possession,
        p1_pass_acc, p2_pass_acc, p1_red_cards, p2_red_cards,
        ai_confidence, raw_ai_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
    ).run(
      uid('mg'),
      matchId,
      gameNumber,
      score1,
      score2,
      penalties1,
      penalties2,
      gameWinner,
      actor.id,
      storedProofUrl,
      storedProofSha256,
      telemetry?.p1Xg ?? null,
      telemetry?.p2Xg ?? null,
      telemetry?.p1Shots ?? null,
      telemetry?.p2Shots ?? null,
      telemetry?.p1Possession ?? null,
      telemetry?.p2Possession ?? null,
      telemetry?.p1PassAcc ?? null,
      telemetry?.p2PassAcc ?? null,
      telemetry?.p1RedCards ?? 0,
      telemetry?.p2RedCards ?? 0,
      telemetry?.aiConfidence ?? null,
      telemetry?.aiSummaryJson ?? null,
      now
    );

    if (telemetry) {
      updateUserTelemetryAverage(
        p1Id,
        telemetry.p1Xg,
        telemetry.p1Possession,
        telemetry.p1PassAcc
      );
      updateUserTelemetryAverage(
        p2Id,
        telemetry.p2Xg,
        telemetry.p2Possession,
        telemetry.p2PassAcc
      );
    }

    // Обчислюємо підсумковий рахунок серії (для BO3/BO5 — завжди рахуємо перемоги в іграх серії + реальні голи!)
    let finalS1 = score1;
    let finalS2 = score2;
    let totalGoals1 = score1;
    let totalGoals2 = score2;
    let finalPen1 = penalties1;
    let finalPen2 = penalties2;
    let seriesDecided = true;

    if (seriesFmt === 'BO3' || seriesFmt === 'BO5') {
      const targetWins = seriesFmt === 'BO5' ? 3 : 2;
      if (isTechnicalForfeit) {
        finalS1 = score1 > score2 ? targetWins : 0;
        finalS2 = score2 > score1 ? targetWins : 0;
        totalGoals1 = score1;
        totalGoals2 = score2;
        finalPen1 = null;
        finalPen2 = null;
        seriesDecided = true;
      } else {
        const allGames = db
          .prepare(
            'SELECT * FROM match_games WHERE match_id = ? ORDER BY game_number ASC'
          )
          .all(matchId);

        let wins1 = 0;
        let wins2 = 0;
        let goalsSum1 = 0;
        let goalsSum2 = 0;
        for (const g of allGames) {
          goalsSum1 += Number(g.p1_goals ?? 0);
          goalsSum2 += Number(g.p2_goals ?? 0);
          if (String(g.winner_id) === p1Id) wins1 += 1;
          else if (String(g.winner_id) === p2Id) wins2 += 1;
        }
        finalS1 = wins1;
        finalS2 = wins2;
        totalGoals1 = goalsSum1;
        totalGoals2 = goalsSum2;
        finalPen1 = null;
        finalPen2 = null;
        seriesDecided = wins1 >= targetWins || wins2 >= targetWins;
      }
    }

    const aiStatus: AiVerificationStatus =
      telemetry?.aiVerificationStatus ??
      (storedProofUrl ? 'VERIFIED' : 'NONE');
    const aiConf = telemetry?.aiConfidence ?? null;

    if (!seriesDecided) {
      db.prepare(
        `
        UPDATE matches
        SET score1 = ?, score2 = ?, submitted_by_id = ?,
            proof_image_url = COALESCE(?, proof_image_url),
            ai_verification_status = ?, ai_confidence = COALESCE(?, ai_confidence),
            updated_at = ?
        WHERE id = ?
      `
      ).run(
        finalS1,
        finalS2,
        actor.id,
        storedProofUrl,
        aiStatus,
        aiConf,
        now,
        matchId
      );
      return {
        tournamentId,
        opponentId: actor.id === p1Id ? p2Id : p1Id,
        completed: false,
        s1: finalS1,
        s2: finalS2,
      };
    }

    const { winnerId, loserId } = computeWinnerAndLoser(
      stage,
      p1Id,
      p2Id,
      finalS1,
      finalS2,
      finalPen1,
      finalPen2
    );

    const shouldComplete = isAdmin || instantConfirm;
    const wasCompleted =
      String(row.status) === 'COMPLETED' &&
      row.score1 !== null &&
      row.score2 !== null;

    const kFactor = stage === 'PLAYOFF' ? 32 : 24;

    if (wasCompleted) {
      const prevGames = db
        .prepare('SELECT p1_goals, p2_goals FROM match_games WHERE match_id = ?')
        .all(matchId);
      const prevGoals1 =
        prevGames.length > 0
          ? prevGames.reduce((acc, g) => acc + Number(g.p1_goals ?? 0), 0)
          : Number(row.score1);
      const prevGoals2 =
        prevGames.length > 0
          ? prevGames.reduce((acc, g) => acc + Number(g.p2_goals ?? 0), 0)
          : Number(row.score2);
      applyMatchStatsDeltaToUsers(
        p1Id,
        p2Id,
        Number(row.score1),
        Number(row.score2),
        -1,
        kFactor,
        prevGoals1,
        prevGoals2
      );
    }

    if (shouldComplete) {
      db.prepare(
        `
        UPDATE matches
        SET score1 = ?, score2 = ?, penalties1 = ?, penalties2 = ?,
            winner_id = ?, status = 'COMPLETED', submitted_by_id = ?,
            auto_confirm_at = NULL,
            proof_image_url = COALESCE(?, proof_image_url),
            ai_verification_status = ?, ai_confidence = COALESCE(?, ai_confidence),
            ai_summary_json = COALESCE(?, ai_summary_json),
            admin_note = COALESCE(?, admin_note),
            dispute_reason = NULL,
            updated_at = ?
        WHERE id = ?
      `
      ).run(
        finalS1,
        finalS2,
        finalPen1,
        finalPen2,
        winnerId,
        actor.id,
        storedProofUrl,
        aiStatus,
        aiConf,
        telemetry?.aiSummaryJson ?? null,
        adminNote ?? (isAdmin ? 'Затверджено арбітром' : null),
        now,
        matchId
      );

      applyMatchStatsDeltaToUsers(
        p1Id,
        p2Id,
        finalS1,
        finalS2,
        1,
        kFactor,
        totalGoals1,
        totalGoals2
      );

      if (stage === 'PLAYOFF') {
        advancePlayoffWinnerAndLoser(row, winnerId, loserId);
        recalculatePickemScores(tournamentId);
      }
    } else {
      const autoConfirmMins = trn?.autoConfirmMinutes ?? 30;
      const autoConfirmIso = new Date(
        Date.now() + autoConfirmMins * 60 * 1000
      ).toISOString();

      db.prepare(
        `
        UPDATE matches
        SET score1 = ?, score2 = ?, penalties1 = ?, penalties2 = ?,
            winner_id = NULL, status = 'PENDING_CONFIRM', submitted_by_id = ?,
            auto_confirm_at = ?,
            proof_image_url = COALESCE(?, proof_image_url),
            ai_verification_status = ?, ai_confidence = COALESCE(?, ai_confidence),
            ai_summary_json = COALESCE(?, ai_summary_json),
            updated_at = ?
        WHERE id = ?
      `
      ).run(
        finalS1,
        finalS2,
        finalPen1,
        finalPen2,
        actor.id,
        autoConfirmIso,
        storedProofUrl,
        aiStatus,
        aiConf,
        telemetry?.aiSummaryJson ?? null,
        now,
        matchId
      );
    }

    return {
      tournamentId,
      opponentId: actor.id === p1Id ? p2Id : p1Id,
      completed: shouldComplete,
      s1: finalS1,
      s2: finalS2,
    };
  });

  emitRealtimeEvent('match:update', {
    tournamentId: notifyMeta.tournamentId,
    matchId,
  });
  if (notifyMeta.completed) {
    emitRealtimeEvent('bracket:update', {
      tournamentId: notifyMeta.tournamentId,
    });
  } else if (notifyMeta.opponentId) {
    void import('./telegram-bot')
      .then((tg) =>
        tg.notifyOpponentScoreSubmitted({
          matchId,
          opponentUserId: notifyMeta.opponentId,
          submittedByNickname: actor.nickname,
          score1: notifyMeta.s1,
          score2: notifyMeta.s2,
        })
      )
      .catch(() => {});
  }
}

export function confirmPendingMatch(matchId: string, actor: User) {
  const db = getDb();
  const tournamentId = runInTransaction(db, () => {
    const row = db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId);
    if (!row) throw new Error('Матч не знайдено.');
    const isAdmin = isPrivilegedRole(actor.role);
    if (
      String(row.status) !== 'PENDING_CONFIRM' &&
      !(isAdmin && String(row.status) === 'DISPUTED')
    ) {
      throw new Error('Цей матч не очікує підтвердження.');
    }

    const p1Id = String(row.player1_id);
    const p2Id = String(row.player2_id);
    const submittedBy = row.submitted_by_id ? String(row.submitted_by_id) : null;

    if (!isAdmin) {
      if (actor.id !== p1Id && actor.id !== p2Id) {
        throw new Error(
          'Підтвердити рахунок може лише учасник матчу або арбітр.'
        );
      }
      if (actor.id === submittedBy) {
        throw new Error(
          'Очікується підтвердження від вашого суперника (або автопідтвердження таймером).'
        );
      }
    }

    const s1 = Number(row.score1);
    const s2 = Number(row.score2);
    const pen1 = row.penalties1 !== null ? Number(row.penalties1) : null;
    const pen2 = row.penalties2 !== null ? Number(row.penalties2) : null;
    const stage = String(row.stage);
    const tId = String(row.tournament_id);

    const { winnerId, loserId } = computeWinnerAndLoser(
      stage,
      p1Id,
      p2Id,
      s1,
      s2,
      pen1,
      pen2
    );

    const now = new Date().toISOString();
    db.prepare(
      `
      UPDATE matches
      SET winner_id = ?, status = 'COMPLETED', auto_confirm_at = NULL,
          admin_note = ?, dispute_reason = NULL, updated_at = ?
      WHERE id = ?
    `
    ).run(
      winnerId,
      isAdmin ? 'Затверджено арбітром турніру' : 'Підтверджено суперником',
      now,
      matchId
    );

    const gameTotals = db
      .prepare('SELECT p1_goals, p2_goals FROM match_games WHERE match_id = ?')
      .all(matchId);
    const actualGoals1 =
      gameTotals.length > 0
        ? gameTotals.reduce((acc, g) => acc + Number(g.p1_goals ?? 0), 0)
        : s1;
    const actualGoals2 =
      gameTotals.length > 0
        ? gameTotals.reduce((acc, g) => acc + Number(g.p2_goals ?? 0), 0)
        : s2;

    applyMatchStatsDeltaToUsers(
      p1Id,
      p2Id,
      s1,
      s2,
      1,
      stage === 'PLAYOFF' ? 32 : 24,
      actualGoals1,
      actualGoals2
    );

    if (stage === 'PLAYOFF') {
      advancePlayoffWinnerAndLoser(row, winnerId, loserId);
      recalculatePickemScores(tId);
    }

    return tId;
  });

  emitRealtimeEvent('match:update', { tournamentId, matchId });
  emitRealtimeEvent('bracket:update', { tournamentId });
}

export function autoConfirmExpiredMatches(): number {
  const db = getDb();
  const nowIso = new Date().toISOString();
  const expiredRows = db
    .prepare(
      "SELECT id FROM matches WHERE status = 'PENDING_CONFIRM' AND auto_confirm_at IS NOT NULL AND auto_confirm_at <= ?"
    )
    .all(nowIso);

  if (expiredRows.length === 0) return 0;

  const systemReferee: User = {
    id: 'usr_admin',
    nickname: 'AutoVAR_Timer',
    fullName: 'AI Auto-Confirm',
    email: '',
    city: 'Київ',
    platform: 'PS5',
    eaId: '',
    telegram: '',
    role: 'REFEREE',
    badge: 'BROTHERS_CLUB',
    eloRating: 1500,
    seasonPoints: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    tournamentsWon: 0,
    qualifiedAnnual: false,
    telemetryGames: 0,
    avgXg: 0,
    avgPossession: 50,
    avgPassAcc: 85,
    totalDonatedKopiyky: 0,
    onboardingDone: true,
    avatarColor: '#F5C451',
    createdAt: nowIso,
  };

  let confirmed = 0;
  for (const r of expiredRows) {
    try {
      confirmPendingMatch(String(r.id), systemReferee);
      confirmed += 1;
    } catch {
      // Skip invalid match state
    }
  }
  return confirmed;
}

export function disputeMatch(params: {
  matchId: string;
  actor: User;
  reason: string;
  disputeImageUrl?: string | null;
}) {
  const db = getDb();
  const { matchId, actor, reason, disputeImageUrl = null } = params;
  if (!reason.trim()) {
    throw new Error('Опишіть причину спору для AI-арбітра та головного судді.');
  }

  let storedDisputeImg: string | null = null;
  if (disputeImageUrl && disputeImageUrl.trim()) {
    storedDisputeImg = saveUploadedImage(disputeImageUrl, 'matches').publicUrl;
  }

  const tournamentId = runInTransaction(db, () => {
    const row = db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId);
    if (!row) throw new Error('Матч не знайдено.');

    const p1Id = row.player1_id ? String(row.player1_id) : null;
    const p2Id = row.player2_id ? String(row.player2_id) : null;
    if (
      !isPrivilegedRole(actor.role) &&
      actor.id !== p1Id &&
      actor.id !== p2Id
    ) {
      throw new Error('Відкрити спір VAR може лише учасник матчу.');
    }

    db.prepare(
      `
      UPDATE matches
      SET status = 'DISPUTED',
          auto_confirm_at = NULL,
          dispute_reason = ?,
          dispute_image_url = COALESCE(?, dispute_image_url),
          updated_at = ?
      WHERE id = ?
    `
    ).run(reason.trim(), storedDisputeImg, new Date().toISOString(), matchId);

    return String(row.tournament_id);
  });

  emitRealtimeEvent('match:update', { tournamentId, matchId });
}

export function saveAiArbiterVerdict(
  matchId: string,
  verdict: AiArbiterVerdict
): void {
  const db = getDb();
  const row = db
    .prepare('SELECT tournament_id FROM matches WHERE id = ?')
    .get(matchId);
  if (!row) return;
  db.prepare(
    'UPDATE matches SET ai_arbiter_verdict_json = ?, updated_at = ? WHERE id = ?'
  ).run(JSON.stringify(verdict), new Date().toISOString(), matchId);
  emitRealtimeEvent('match:update', {
    tournamentId: String(row.tournament_id),
    matchId,
  });
}

// ============================================================================
// Live Console Matchmaking ("🟢 Я біля консолі ЗАРАЗ")
// ============================================================================

export function setPlayerReadyStatus(params: {
  userId: string;
  tournamentId?: string;
  durationMinutes?: number;
  note?: string;
}): ReadyPlayerEntry[] {
  const db = getDb();
  const now = new Date();
  const mins = Math.min(180, Math.max(15, params.durationMinutes ?? 60));
  const expIso = new Date(now.getTime() + mins * 60 * 1000).toISOString();

  let targetTournamentId = params.tournamentId;
  if (!targetTournamentId) {
    const partRow = db
      .prepare(
        `
        SELECT p.tournament_id
        FROM participants p
        JOIN tournaments t ON t.id = p.tournament_id
        WHERE p.user_id = ? AND t.status != 'COMPLETED'
        ORDER BY CASE t.status WHEN 'PLAYOFF' THEN 0 WHEN 'GROUP_STAGE' THEN 1 ELSE 2 END ASC
        LIMIT 1
      `
      )
      .get(params.userId);
    const fallbackTrn =
      partRow?.tournament_id ||
      db
        .prepare(
          "SELECT id FROM tournaments WHERE status != 'COMPLETED' ORDER BY created_at ASC LIMIT 1"
        )
        .get()?.id;
    targetTournamentId = String(fallbackTrn || 'trn_oct_2026');
  }

  db.prepare(
    `
    INSERT INTO ready_queue (user_id, tournament_id, expires_at, note, last_ping_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      tournament_id = excluded.tournament_id,
      expires_at = excluded.expires_at,
      note = excluded.note,
      last_ping_at = excluded.last_ping_at
  `
  ).run(
    params.userId,
    targetTournamentId,
    expIso,
    (params.note || 'Біля консолі • Готовий зіграти матч!').slice(0, 120),
    now.toISOString(),
    now.toISOString()
  );

  emitRealtimeEvent('ready:update', { tournamentId: targetTournamentId });

  // Сповіщаємо суперників по незіграних матчах у Telegram (якщо підключений бот)
  void import('./telegram-bot')
    .then((tg) =>
      tg.notifyOpponentsPlayerReady(params.userId, targetTournamentId!)
    )
    .catch(() => {});

  return listReadyPlayers();
}

export function clearPlayerReadyStatus(userId: string): ReadyPlayerEntry[] {
  const db = getDb();
  db.prepare('DELETE FROM ready_queue WHERE user_id = ?').run(userId);
  emitRealtimeEvent('ready:update');
  return listReadyPlayers();
}

export function listReadyPlayers(tournamentId?: string): ReadyPlayerEntry[] {
  const db = getDb();
  const nowIso = new Date().toISOString();
  const rows = tournamentId
    ? db
        .prepare(
          `
          SELECT rq.*, u.nickname, u.platform, u.ea_id, u.telegram, u.elo_rating, u.badge
          FROM ready_queue rq
          JOIN users u ON u.id = rq.user_id
          WHERE rq.expires_at > ? AND rq.tournament_id = ?
          ORDER BY rq.created_at DESC
        `
        )
        .all(nowIso, tournamentId)
    : db
        .prepare(
          `
          SELECT rq.*, u.nickname, u.platform, u.ea_id, u.telegram, u.elo_rating, u.badge
          FROM ready_queue rq
          JOIN users u ON u.id = rq.user_id
          WHERE rq.expires_at > ?
          ORDER BY rq.created_at DESC
        `
        )
        .all(nowIso);

  const playoffRows = db
    .prepare(
      `
      SELECT player1_id, player2_id, playoff_round
      FROM matches
      WHERE stage = 'PLAYOFF' AND status IN ('SCHEDULED', 'PENDING_CONFIRM', 'DISPUTED')
        AND player1_id IS NOT NULL AND player2_id IS NOT NULL
    `
    )
    .all() as Array<{ player1_id: string; player2_id: string; playoff_round: string | null }>;

  const liveUserRounds = new Map<string, string>();
  for (const pm of playoffRows) {
    const lbl = pm.playoff_round === 'FINAL' ? 'Гранд-Фінал' : pm.playoff_round === 'SF' ? 'Півфінал 1/2' : 'Плей-офф';
    liveUserRounds.set(String(pm.player1_id), `⚔️ Готовий до матчу (${lbl})`);
    liveUserRounds.set(String(pm.player2_id), `⚔️ Готовий до матчу (${lbl})`);
  }

  return rows.map((r) => {
    const uidVal = String(r.user_id);
    const liveLbl = liveUserRounds.get(uidVal) ?? null;
    return {
      userId: uidVal,
      nickname: String(r.nickname),
      platform: String(r.platform) as PlatformType,
      eaId: String(r.ea_id),
      telegram: String(r.telegram),
      eloRating: Number(r.elo_rating ?? 1200),
      badge: String(r.badge || 'NONE') as UserBadge,
      tournamentId: String(r.tournament_id),
      expiresAt: String(r.expires_at),
      note: String(r.note || ''),
      inLiveMatch: Boolean(liveLbl),
      liveMatchLabel: liveLbl,
    };
  });
}

// ============================================================================
// Head-to-Head Analytics & Match Room Coordination Chat
// ============================================================================

export function computeHeadToHead(p1Id: string, p2Id: string): HeadToHeadSummary {
  const db = getDb();
  const u1 = db
    .prepare('SELECT elo_rating FROM users WHERE id = ?')
    .get(p1Id) as { elo_rating: number } | undefined;
  const u2 = db
    .prepare('SELECT elo_rating FROM users WHERE id = ?')
    .get(p2Id) as { elo_rating: number } | undefined;

  const elo1 = Number(u1?.elo_rating ?? 1200);
  const elo2 = Number(u2?.elo_rating ?? 1200);
  const p1WinProbPct = Math.round((1 / (1 + Math.pow(10, (elo2 - elo1) / 400))) * 100);
  const p2WinProbPct = 100 - p1WinProbPct;

  let p1Wins = 0;
  let p2Wins = 0;
  let draws = 0;
  let p1Goals = 0;
  let p2Goals = 0;
  let totalPlayed = 0;

  const tMatches = db
    .prepare(
      `
      SELECT player1_id, player2_id, score1, score2, winner_id
      FROM matches
      WHERE status = 'COMPLETED'
        AND ((player1_id = ? AND player2_id = ?) OR (player1_id = ? AND player2_id = ?))
    `
    )
    .all(p1Id, p2Id, p2Id, p1Id);

  for (const m of tMatches) {
    if (m.score1 === null || m.score2 === null) continue;
    totalPlayed += 1;
    const isDirect = String(m.player1_id) === p1Id;
    const g1 = isDirect ? Number(m.score1) : Number(m.score2);
    const g2 = isDirect ? Number(m.score2) : Number(m.score1);
    p1Goals += g1;
    p2Goals += g2;
    if (m.winner_id === p1Id) p1Wins += 1;
    else if (m.winner_id === p2Id) p2Wins += 1;
    else if (g1 > g2) p1Wins += 1;
    else if (g2 > g1) p2Wins += 1;
    else draws += 1;
  }

  const duels = db
    .prepare(
      `
      SELECT challenger_id, accepted_by_id, score1, score2, winner_id
      FROM open_challenges
      WHERE status = 'COMPLETED'
        AND ((challenger_id = ? AND accepted_by_id = ?) OR (challenger_id = ? AND accepted_by_id = ?))
    `
    )
    .all(p1Id, p2Id, p2Id, p1Id);

  for (const d of duels) {
    if (d.score1 === null || d.score2 === null) continue;
    totalPlayed += 1;
    const isDirect = String(d.challenger_id) === p1Id;
    const g1 = isDirect ? Number(d.score1) : Number(d.score2);
    const g2 = isDirect ? Number(d.score2) : Number(d.score1);
    p1Goals += g1;
    p2Goals += g2;
    if (d.winner_id === p1Id) p1Wins += 1;
    else if (d.winner_id === p2Id) p2Wins += 1;
    else if (g1 > g2) p1Wins += 1;
    else if (g2 > g1) p2Wins += 1;
    else draws += 1;
  }

  return {
    p1Id,
    p2Id,
    totalPlayed,
    p1Wins,
    p2Wins,
    draws,
    p1Goals,
    p2Goals,
    p1WinProbPct,
    p2WinProbPct,
  };
}

export function listMatchMessages(matchId: string): MatchMessage[] {
  const db = getDb();
  const rows = db
    .prepare(
      `
      SELECT mm.*, u.nickname, u.avatar_color
      FROM match_messages mm
      JOIN users u ON u.id = mm.sender_id
      WHERE mm.match_id = ?
      ORDER BY mm.created_at ASC
      LIMIT 30
    `
    )
    .all(matchId);

  return rows.map((r) => ({
    id: String(r.id),
    matchId: String(r.match_id),
    senderId: String(r.sender_id),
    senderNickname: String(r.nickname),
    senderAvatarColor: String(r.avatar_color || '#00F59B'),
    body: String(r.body),
    isQuickPing: Boolean(Number(r.is_quick_ping ?? 0)),
    createdAt: String(r.created_at),
  }));
}

export function postMatchMessage(params: {
  matchId: string;
  actor: User;
  body: string;
  isQuickPing?: boolean;
}): MatchMessage[] {
  const db = getDb();
  const cleanBody = params.body.trim().slice(0, 180);
  if (!cleanBody) {
    throw new Error('Введіть текст повідомлення.');
  }

  const row = db
    .prepare('SELECT tournament_id, player1_id, player2_id FROM matches WHERE id = ?')
    .get(params.matchId) as
    | { tournament_id: string; player1_id: string | null; player2_id: string | null }
    | undefined;

  if (!row) {
    throw new Error('Матч не знайдено.');
  }

  const isMember =
    params.actor.id === row.player1_id ||
    params.actor.id === row.player2_id ||
    isPrivilegedRole(params.actor.role);
  if (!isMember) {
    throw new Error('Писати у кімнату матчу можуть лише його учасники або арбітр.');
  }

  const nowIso = new Date().toISOString();
  db.prepare(
    `
    INSERT INTO match_messages (id, match_id, sender_id, body, is_quick_ping, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `
  ).run(
    uid('mmsg'),
    params.matchId,
    params.actor.id,
    cleanBody,
    params.isQuickPing ? 1 : 0,
    nowIso
  );

  emitRealtimeEvent('match:update', {
    tournamentId: String(row.tournament_id),
    matchId: params.matchId,
  });

  return listMatchMessages(params.matchId);
}

export function searchArena(query: string): ArenaSearchResults {
  const db = getDb();
  const q = query.trim().toLowerCase();
  const readyMap = getActiveReadyMap();

  const playerRows = db
    .prepare(
      `
      SELECT id, nickname, ea_id, city, platform, elo_rating, badge, avatar_color, avatar_url
      FROM users
      WHERE role = 'PLAYER'
      ORDER BY elo_rating DESC, season_points DESC
    `
    )
    .all();

  const matchedPlayers = playerRows
    .map((r) => ({
      id: String(r.id),
      nickname: String(r.nickname),
      eaId: String(r.ea_id || ''),
      city: String(r.city || 'Київ'),
      platform: String(r.platform || 'PS5') as PlatformType,
      eloRating: Number(r.elo_rating ?? 1200),
      badge: String(r.badge || 'NONE') as UserBadge,
      avatarColor: String(r.avatar_color || '#00F59B'),
      avatarUrl: r.avatar_url ? String(r.avatar_url) : '',
      isReadyNow: readyMap.has(String(r.id)),
    }))
    .filter((p) => {
      if (!q) return true;
      return (
        p.nickname.toLowerCase().includes(q) ||
        p.eaId.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => Number(b.isReadyNow) - Number(a.isReadyNow) || b.eloRating - a.eloRating)
    .slice(0, 8);

  const tournaments = listTournaments()
    .filter((t) => {
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.subtitle.toLowerCase().includes(q) ||
        t.monthLabel.toLowerCase().includes(q)
      );
    })
    .slice(0, 4)
    .map((t) => ({
      id: t.id,
      slug: t.slug,
      title: t.title,
      status: t.status,
      format: t.format,
      monthLabel: t.monthLabel,
      participantCount: t.participantCount,
      maxPlayers: t.maxPlayers,
    }));

  return { players: matchedPlayers, tournaments };
}

// ============================================================================
// Live Open 1v1 Challenges ("Швидкі Дуелі 1v1: ELO Ladder & Спаринги")
// ============================================================================

function hydrateChallengeRow(row: Record<string, unknown>, db: ReturnType<typeof getDb>): OpenChallenge {
  const getUserSummary = (uidVal: string | null) => {
    if (!uidVal) return null;
    const u = db
      .prepare('SELECT id, nickname, platform, ea_id, telegram, elo_rating, badge, city, avatar_color FROM users WHERE id = ?')
      .get(uidVal) as Record<string, unknown> | undefined;
    if (!u) return null;
    return {
      userId: String(u.id),
      nickname: String(u.nickname),
      platform: String(u.platform || 'PS5') as PlatformType,
      eaId: String(u.ea_id || ''),
      telegram: String(u.telegram || ''),
      eloRating: Number(u.elo_rating ?? 1200),
      badge: String(u.badge || 'NONE') as UserBadge,
      city: String(u.city || 'Київ'),
      avatarColor: String(u.avatar_color || '#00F59B'),
    };
  };

  return {
    id: String(row.id),
    challengerId: String(row.challenger_id),
    challenger: getUserSummary(String(row.challenger_id)),
    acceptedById: row.accepted_by_id ? String(row.accepted_by_id) : null,
    acceptedBy: row.accepted_by_id ? getUserSummary(String(row.accepted_by_id)) : null,
    platform: String(row.platform || 'PS5') as PlatformType | 'ANY',
    gameMode: String(row.game_mode || 'ULTIMATE_TEAM') as GameMode,
    eloMin: Number(row.elo_min ?? 1000),
    eloMax: Number(row.elo_max ?? 1900),
    note: String(row.note || ''),
    isRanked: row.is_ranked !== undefined ? Boolean(Number(row.is_ranked)) : true,
    seriesFormat: row.series_format === 'BO3' ? 'BO3' : 'BO1',
    targetOpponentId: row.target_opponent_id ? String(row.target_opponent_id) : null,
    targetOpponent: row.target_opponent_id ? getUserSummary(String(row.target_opponent_id)) : null,
    score1: row.score1 !== null && row.score1 !== undefined ? Number(row.score1) : null,
    score2: row.score2 !== null && row.score2 !== undefined ? Number(row.score2) : null,
    submittedById: row.submitted_by_id ? String(row.submitted_by_id) : null,
    winnerId: row.winner_id ? String(row.winner_id) : null,
    proofImageUrl: row.proof_image_url ? String(row.proof_image_url) : null,
    eloDelta: row.elo_delta !== null && row.elo_delta !== undefined ? Number(row.elo_delta) : null,
    completedAt: row.completed_at ? String(row.completed_at) : null,
    status: String(row.status || 'OPEN') as OpenChallenge['status'],
    expiresAt: String(row.expires_at),
    createdAt: String(row.created_at),
  };
}

export function listOpenChallenges(limit = 16): OpenChallenge[] {
  const db = getDb();
  const nowIso = new Date().toISOString();
  const recentCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  let rows = db
    .prepare(
      `
      SELECT * FROM open_challenges
      WHERE (status IN ('OPEN', 'ACCEPTED', 'PENDING_CONFIRM') AND expires_at > ?)
         OR (status = 'COMPLETED' AND completed_at > ?)
      ORDER BY
        CASE status
          WHEN 'PENDING_CONFIRM' THEN 0
          WHEN 'ACCEPTED' THEN 1
          WHEN 'OPEN' THEN 2
          ELSE 3
        END ASC,
        created_at DESC
      LIMIT ?
    `
    )
    .all(nowIso, recentCutoff, limit) as Array<Record<string, unknown>>;

  // Keep seeded sparring board active cleanly if demo seed rows expired
  if (rows.length === 0) {
    const nextExp = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    db.prepare(
      "UPDATE open_challenges SET expires_at = ? WHERE id LIKE 'chl_seed_%' AND status = 'OPEN'"
    ).run(nextExp);
    rows = db
      .prepare(
        `
        SELECT * FROM open_challenges
        WHERE (status IN ('OPEN', 'ACCEPTED', 'PENDING_CONFIRM') AND expires_at > ?)
           OR (status = 'COMPLETED' AND completed_at > ?)
        ORDER BY
          CASE status
            WHEN 'PENDING_CONFIRM' THEN 0
            WHEN 'ACCEPTED' THEN 1
            WHEN 'OPEN' THEN 2
            ELSE 3
          END ASC,
          created_at DESC
        LIMIT ?
      `
      )
      .all(nowIso, recentCutoff, limit) as Array<Record<string, unknown>>;
  }

  return rows.map((r) => hydrateChallengeRow(r, db));
}

export function createOpenChallenge(params: {
  userId: string;
  platform: PlatformType | 'ANY';
  gameMode: GameMode;
  eloMin?: number;
  eloMax?: number;
  note?: string;
  isRanked?: boolean;
  seriesFormat?: 'BO1' | 'BO3';
  targetOpponentId?: string | null;
}): OpenChallenge[] {
  const db = getDb();
  const nowIso = new Date().toISOString();
  const activeCount = db
    .prepare(
      "SELECT COUNT(*) AS cnt FROM open_challenges WHERE challenger_id = ? AND status IN ('OPEN', 'ACCEPTED', 'PENDING_CONFIRM') AND expires_at > ?"
    )
    .get(params.userId, nowIso) as { cnt: number };

  if (Number(activeCount?.cnt ?? 0) >= 3) {
    throw new Error('У вас вже є 3 активні виклики або незавершені дуелі 1v1.');
  }

  if (params.targetOpponentId && params.targetOpponentId === params.userId) {
    throw new Error('Не можна кинути виклик самому собі.');
  }

  const id = uid('chl');
  const expIso = new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString();
  const isRanked = params.isRanked !== undefined ? Boolean(params.isRanked) : true;
  const seriesFormat = params.seriesFormat === 'BO3' ? 'BO3' : 'BO1';
  const note =
    (params.note || '').trim().slice(0, 140) ||
    (isRanked
      ? `Рейтингова дуель 1v1 (${seriesFormat}) на ELO!`
      : `Товариський спаринг 1v1 (${seriesFormat})`);
  const eloMin = Math.max(800, Math.min(2500, Number(params.eloMin ?? 1000)));
  const eloMax = Math.max(eloMin, Math.min(2500, Number(params.eloMax ?? 2100)));

  db.prepare(
    `
    INSERT INTO open_challenges (
      id, challenger_id, accepted_by_id, platform, game_mode, elo_min, elo_max, note,
      is_ranked, series_format, target_opponent_id, status, expires_at, created_at
    ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?, ?)
  `
  ).run(
    id,
    params.userId,
    params.platform,
    params.gameMode,
    eloMin,
    eloMax,
    note,
    isRanked ? 1 : 0,
    seriesFormat,
    params.targetOpponentId || null,
    expIso,
    nowIso
  );

  emitRealtimeEvent('ready:update');
  return listOpenChallenges();
}

export function acceptOpenChallenge(params: {
  challengeId: string;
  userId: string;
}): OpenChallenge[] {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM open_challenges WHERE id = ?')
    .get(params.challengeId) as Record<string, unknown> | undefined;
  if (!row) {
    throw new Error('Виклик не знайдено.');
  }
  if (String(row.challenger_id) === params.userId) {
    throw new Error('Не можна прийняти власний виклик.');
  }
  if (String(row.status) !== 'OPEN') {
    throw new Error('Цей виклик вже прийнято іншим гравцем або скасовано.');
  }
  if (row.target_opponent_id && String(row.target_opponent_id) !== params.userId) {
    throw new Error('Цей прямий виклик адресовано іншому гравцю.');
  }
  const extendedExp = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString();
  db.prepare(
    "UPDATE open_challenges SET status = 'ACCEPTED', accepted_by_id = ?, expires_at = ? WHERE id = ?"
  ).run(params.userId, extendedExp, params.challengeId);
  emitRealtimeEvent('ready:update');
  return listOpenChallenges();
}

export function submitChallengeScore(params: {
  challengeId: string;
  actor: User;
  score1: number;
  score2: number;
  proofImageUrl?: string | null;
}): OpenChallenge[] {
  const db = getDb();
  const { challengeId, actor, score1, score2, proofImageUrl = null } = params;
  if (
    !Number.isInteger(score1) ||
    !Number.isInteger(score2) ||
    score1 < 0 ||
    score2 < 0 ||
    score1 > 30 ||
    score2 > 30
  ) {
    throw new Error('Вкажіть коректний рахунок дуелі (від 0 до 30).');
  }

  let storedProofUrl: string | null = null;
  if (proofImageUrl && proofImageUrl.trim()) {
    storedProofUrl = saveUploadedImage(proofImageUrl, 'matches').publicUrl;
  }

  runInTransaction(db, () => {
    const row = db
      .prepare('SELECT * FROM open_challenges WHERE id = ?')
      .get(challengeId) as Record<string, unknown> | undefined;
    if (!row) throw new Error('Дуель не знайдено.');

    const chId = String(row.challenger_id);
    const accId = row.accepted_by_id ? String(row.accepted_by_id) : null;
    if (!accId) throw new Error('Спочатку хтось має прийняти виклик.');

    const isAdmin = isPrivilegedRole(actor.role);
    if (!isAdmin && actor.id !== chId && actor.id !== accId) {
      throw new Error('Подати рахунок можуть лише учасники цієї дуелі.');
    }
    if (String(row.status) !== 'ACCEPTED' && String(row.status) !== 'PENDING_CONFIRM') {
      throw new Error('Ця дуель вже завершена або скасована.');
    }
    if (Boolean(Number(row.is_ranked)) && row.series_format === 'BO3' && score1 === score2) {
      throw new Error('У серії BO3 має бути переможець (вкажіть переможний рахунок).');
    }

    if (isAdmin) {
      const winnerId = score1 > score2 ? chId : score2 > score1 ? accId : null;
      const isRanked = Boolean(Number(row.is_ranked ?? 1));
      const eloDelta = isRanked
        ? applyMatchStatsDeltaToUsers(chId, accId, score1, score2, 1, 16)
        : 0;
      db.prepare(
        `
        UPDATE open_challenges
        SET score1 = ?, score2 = ?, submitted_by_id = ?, winner_id = ?,
            proof_image_url = COALESCE(?, proof_image_url),
            elo_delta = ?, status = 'COMPLETED', completed_at = ?
        WHERE id = ?
      `
      ).run(
        score1,
        score2,
        actor.id,
        winnerId,
        storedProofUrl,
        eloDelta,
        new Date().toISOString(),
        challengeId
      );
    } else {
      db.prepare(
        `
        UPDATE open_challenges
        SET score1 = ?, score2 = ?, submitted_by_id = ?,
            proof_image_url = COALESCE(?, proof_image_url),
            status = 'PENDING_CONFIRM'
        WHERE id = ?
      `
      ).run(score1, score2, actor.id, storedProofUrl, challengeId);
    }
  });

  emitRealtimeEvent('ready:update');
  return listOpenChallenges();
}

export function confirmChallengeScore(params: {
  challengeId: string;
  actor: User;
}): OpenChallenge[] {
  const db = getDb();
  runInTransaction(db, () => {
    const row = db
      .prepare('SELECT * FROM open_challenges WHERE id = ?')
      .get(params.challengeId) as Record<string, unknown> | undefined;
    if (!row) throw new Error('Дуель не знайдено.');
    if (String(row.status) !== 'PENDING_CONFIRM') {
      throw new Error('Ця дуель не очікує підтвердження.');
    }

    const chId = String(row.challenger_id);
    const accId = row.accepted_by_id ? String(row.accepted_by_id) : null;
    if (!accId) throw new Error('Суперник дуелі не визначений.');

    const isAdmin = isPrivilegedRole(params.actor.role);
    if (!isAdmin) {
      if (params.actor.id !== chId && params.actor.id !== accId) {
        throw new Error('Підтвердити рахунок може лише учасник дуелі.');
      }
      if (params.actor.id === String(row.submitted_by_id)) {
        throw new Error('Очікується підтвердження від суперника.');
      }
    }

    const s1 = Number(row.score1 ?? 0);
    const s2 = Number(row.score2 ?? 0);
    const winnerId = s1 > s2 ? chId : s2 > s1 ? accId : null;
    const isRanked = Boolean(Number(row.is_ranked ?? 1));
    const eloDelta = isRanked
      ? applyMatchStatsDeltaToUsers(chId, accId, s1, s2, 1, 16)
      : 0;

    db.prepare(
      `
      UPDATE open_challenges
      SET winner_id = ?, elo_delta = ?, status = 'COMPLETED', completed_at = ?
      WHERE id = ?
    `
    ).run(winnerId, eloDelta, new Date().toISOString(), params.challengeId);
  });

  emitRealtimeEvent('ready:update');
  return listOpenChallenges();
}

export function cancelOpenChallenge(params: {
  challengeId: string;
  userId: string;
  isAdmin?: boolean;
}): OpenChallenge[] {
  const db = getDb();
  const row = db
    .prepare('SELECT challenger_id FROM open_challenges WHERE id = ?')
    .get(params.challengeId) as { challenger_id: string } | undefined;
  if (!row) return listOpenChallenges();
  if (row.challenger_id !== params.userId && !params.isAdmin) {
    throw new Error('Ви можете скасувати лише власний виклик.');
  }
  db.prepare("UPDATE open_challenges SET status = 'CANCELLED' WHERE id = ?").run(
    params.challengeId
  );
  emitRealtimeEvent('ready:update');
  return listOpenChallenges();
}

// ============================================================================
// Playoff Pick'em Predictor ("Оракул Арени")
// ============================================================================

const PICKEM_ROUND_POINTS: Record<string, number> = {
  PLAY_IN: 5,
  R16: 8,
  QF: 10,
  SF: 25,
  THIRD: 20,
  FINAL: 50,
};

export function recalculatePickemScores(tournamentId: string): void {
  const db = getDb();
  const completedPlayoff = db
    .prepare(
      "SELECT id, playoff_round, winner_id FROM matches WHERE tournament_id = ? AND stage = 'PLAYOFF' AND status = 'COMPLETED' AND winner_id IS NOT NULL"
    )
    .all(tournamentId);

  const bracketRows = db
    .prepare('SELECT id, picks_json FROM pickem_brackets WHERE tournament_id = ?')
    .all(tournamentId);

  const updStmt = db.prepare(
    'UPDATE pickem_brackets SET points_earned = ?, correct_picks = ? WHERE id = ?'
  );

  for (const br of bracketRows) {
    let picks: Record<string, string> = {};
    try {
      picks = JSON.parse(String(br.picks_json || '{}'));
    } catch {
      picks = {};
    }
    let pts = 0;
    let correct = 0;
    for (const m of completedPlayoff) {
      const mId = String(m.id);
      const wId = String(m.winner_id);
      if (picks[mId] && picks[mId] === wId) {
        correct += 1;
        pts += PICKEM_ROUND_POINTS[String(m.playoff_round || 'QF')] ?? 10;
      }
    }
    updStmt.run(pts, correct, String(br.id));
  }

  emitRealtimeEvent('pickem:update', { tournamentId });
}

export function savePickemBracket(params: {
  tournamentId: string;
  userId: string;
  picks: Record<string, string>;
}): { pointsEarned: number; correctPicks: number } {
  const db = getDb();
  const tournament = getTournamentBySlugOrId(params.tournamentId);
  if (!tournament) throw new Error('Турнір не знайдено.');
  if (tournament.pickemLocked || tournament.status === 'COMPLETED') {
    throw new Error('Прийом прогнозів Pick’em на цей турнір вже закрито.');
  }

  // Забороняємо змінювати прогноз на вже зіграні матчі, зберігаючи попередні вибори для них
  const existingRow = db
    .prepare(
      'SELECT picks_json FROM pickem_brackets WHERE tournament_id = ? AND user_id = ?'
    )
    .get(tournament.id, params.userId);
  let prevPicks: Record<string, string> = {};
  if (existingRow?.picks_json) {
    try {
      prevPicks = JSON.parse(String(existingRow.picks_json));
    } catch {
      prevPicks = {};
    }
  }

  const playoffMatches = getTournamentMatches(tournament.id).filter(
    (m) => m.stage === 'PLAYOFF'
  );
  const mergedPicks: Record<string, string> = { ...prevPicks };
  for (const m of playoffMatches) {
    if (m.status === 'COMPLETED') continue; // Locked!
    if (params.picks[m.id]) {
      mergedPicks[m.id] = String(params.picks[m.id]);
    }
  }

  const now = new Date().toISOString();
  db.prepare(
    `
    INSERT INTO pickem_brackets (id, tournament_id, user_id, picks_json, points_earned, correct_picks, updated_at)
    VALUES (?, ?, ?, ?, 0, 0, ?)
    ON CONFLICT(tournament_id, user_id) DO UPDATE SET
      picks_json = excluded.picks_json,
      updated_at = excluded.updated_at
  `
  ).run(uid('pkm'), tournament.id, params.userId, JSON.stringify(mergedPicks), now);

  recalculatePickemScores(tournament.id);

  const updated = db
    .prepare(
      'SELECT points_earned, correct_picks FROM pickem_brackets WHERE tournament_id = ? AND user_id = ?'
    )
    .get(tournament.id, params.userId);

  return {
    pointsEarned: Number(updated?.points_earned ?? 0),
    correctPicks: Number(updated?.correct_picks ?? 0),
  };
}

export function getPickemData(
  tournamentId: string,
  userId?: string | null
): {
  userPicks: Record<string, string>;
  leaderboard: PickemLeaderboardRow[];
} {
  const db = getDb();
  let userPicks: Record<string, string> = {};
  if (userId) {
    const row = db
      .prepare(
        'SELECT picks_json FROM pickem_brackets WHERE tournament_id = ? AND user_id = ?'
      )
      .get(tournamentId, userId);
    if (row?.picks_json) {
      try {
        userPicks = JSON.parse(String(row.picks_json));
      } catch {
        userPicks = {};
      }
    }
  }

  const rows = db
    .prepare(
      `
      SELECT pb.*, u.nickname, u.badge, u.avatar_color
      FROM pickem_brackets pb
      JOIN users u ON u.id = pb.user_id
      WHERE pb.tournament_id = ?
      ORDER BY pb.points_earned DESC, pb.correct_picks DESC, pb.updated_at ASC
      LIMIT 30
    `
    )
    .all(tournamentId);

  const leaderboard: PickemLeaderboardRow[] = rows.map((r) => {
    let totalPicks = 0;
    try {
      totalPicks = Object.keys(JSON.parse(String(r.picks_json || '{}'))).length;
    } catch {
      totalPicks = 0;
    }
    return {
      userId: String(r.user_id),
      nickname: String(r.nickname),
      badge: String(r.badge || 'NONE') as UserBadge,
      avatarColor: String(r.avatar_color || '#00F59B'),
      pointsEarned: Number(r.points_earned ?? 0),
      correctPicks: Number(r.correct_picks ?? 0),
      totalPicks,
      updatedAt: String(r.updated_at),
    };
  });

  return { userPicks, leaderboard };
}

export function createTournament(input: {
  title: string;
  subtitle: string;
  cupType: CupType;
  format?: TournamentFormat;
  gameMode: GameMode;
  clubPool: ClubPoolType;
  equal95Ovr: boolean;
  prizePoolUah: number;
  entryFeeUah: number;
  maxPlayers: number;
  swissRounds?: number;
  qualifiersCount?: number;
  playoffSeriesFormat?: SeriesFormat;
  finalSeriesFormat?: SeriesFormat;
  monthLabel: string;
  startDate: string;
  rulesNote: string;
}): Tournament {
  const db = getDb();

  if (input.entryFeeUah < 0 || input.entryFeeUah > EA_MAX_ENTRY_FEE_UAH) {
    throw new Error(
      `Згідно з EA Community Tournament Guidelines стартовий внесок не може перевищувати $${EA_MAX_ENTRY_FEE_USD} (~${EA_MAX_ENTRY_FEE_UAH} ₴).`
    );
  }

  const maxPlayers = Math.min(128, Math.max(4, Math.floor(input.maxPlayers || 16)));
  const seasonYear = Number(input.startDate.slice(0, 4)) || 2026;
  const compliance = getEaComplianceSummary(seasonYear);
  if (compliance.totalPrizeUah + input.prizePoolUah > EA_ANNUAL_PRIZE_CAP_UAH) {
    throw new Error(
      `Перевищено річний безліцензійний ліміт EA ($10,000 / ${EA_ANNUAL_PRIZE_CAP_UAH.toLocaleString('uk-UA')} ₴ на рік)! Доступний залишок на ${seasonYear} рік: ${compliance.remainingUah.toLocaleString('uk-UA')} ₴.`
    );
  }

  const baseSlug = input.title
    .toLowerCase()
    .replace(/[^a-z0-9а-яіїєґ]+/gi, '-')
    .replace(/^-+|-+$/g, '');
  const slug = `${baseSlug || 'cup'}-${Math.floor(100 + Math.random() * 899)}`;
  const id = uid('trn');
  const now = new Date().toISOString();

  const defaultPrizes =
    input.cupType === 'ANNUAL'
      ? ANNUAL_DEFAULT_PRIZES
      : MONTHLY_DEFAULT_PRIZES;

  const defaultSum = defaultPrizes.reduce((acc, p) => acc + p.amountUah, 0) || 1;
  const ratio = input.prizePoolUah / defaultSum;
  const scaledPrizes: PrizeTier[] = defaultPrizes.map((p) => ({
    ...p,
    amountUah: Math.round((p.amountUah * ratio) / 50) * 50,
  }));

  const format: TournamentFormat = input.format || 'UCL_SWISS';
  const swissRounds = Math.min(8, Math.max(3, input.swissRounds ?? 5));
  const qualifiersCount =
    input.qualifiersCount ?? (maxPlayers >= 16 ? 8 : 4);
  const playoffSeriesFormat: SeriesFormat =
    input.playoffSeriesFormat || 'BO3';
  const finalSeriesFormat: SeriesFormat = input.finalSeriesFormat || 'BO3';

  db.prepare(
    `
    INSERT INTO tournaments (
      id, slug, title, subtitle, cup_type, format, game_mode, club_pool, equal_95_ovr,
      prize_pool_uah, entry_fee_uah, max_players, swiss_rounds, qualifiers_count,
      playoff_series_format, final_series_format, auto_confirm_minutes, pickem_locked,
      group_size, status, season_year, month_label, start_date, rules_note,
      prize_breakdown_json, champion_user_id, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 30, 0, 4, 'REGISTRATION', ?, ?, ?, ?, ?, NULL, ?)
  `
  ).run(
    id,
    slug,
    input.title.trim(),
    input.subtitle.trim() || 'Благодійний турнір 1v1 з EA SPORTS FC • БУНКЕР UA',
    input.cupType,
    format,
    input.gameMode,
    input.gameMode === 'ULTIMATE_TEAM' ? 'NONE' : input.clubPool,
    input.equal95Ovr ? 1 : 0,
    input.prizePoolUah,
    input.entryFeeUah,
    maxPlayers,
    swissRounds,
    qualifiersCount,
    playoffSeriesFormat,
    finalSeriesFormat,
    seasonYear,
    input.monthLabel.trim() || 'Новий Кубок',
    input.startDate,
    input.rulesNote.trim() ||
      'Матчі 1v1 Cross-Play (PS5 / PC / Xbox Series X|S), тайм 6 хвилин. Донат на банку ЗСУ за бажанням.',
    JSON.stringify(scaledPrizes),
    now
  );

  emitRealtimeEvent('tournament:update', { tournamentId: id });
  const created = getTournamentBySlugOrId(id);
  if (!created) throw new Error('Не вдалося створити турнір.');
  return created;
}

export function finalizeTournamentAndAwardPoints(
  tournamentId: string
): Tournament {
  const db = getDb();
  const updated = runInTransaction(db, () => {
    const tournament = getTournamentBySlugOrId(tournamentId);
    if (!tournament) throw new Error('Турнір не знайдено.');
    if (tournament.status === 'COMPLETED') {
      throw new Error('Цей турнір вже завершено, очки вже нараховані.');
    }

    const matches = getTournamentMatches(tournament.id);
    const finalMatch = matches.find((m) => m.playoffRound === 'FINAL');
    if (
      !finalMatch ||
      finalMatch.status !== 'COMPLETED' ||
      !finalMatch.winnerId
    ) {
      throw new Error(
        'Для завершення турніру необхідно спочатку зіграти та підтвердити ГРАНД-ФІНАЛ.'
      );
    }

    const championId = finalMatch.winnerId;
    const runnerUpId =
      finalMatch.player1Id === championId
        ? finalMatch.player2Id
        : finalMatch.player1Id;

    const thirdMatch = matches.find((m) => m.playoffRound === 'THIRD');
    const thirdId =
      thirdMatch?.status === 'COMPLETED' ? thirdMatch.winnerId : null;
    const fourthId =
      thirdMatch?.status === 'COMPLETED' && thirdId
        ? thirdMatch.player1Id === thirdId
          ? thirdMatch.player2Id
          : thirdMatch.player1Id
        : null;

    const isAnnual = tournament.cupType === 'ANNUAL';
    const pointsByUser = new Map<string, number>();
    const participants = getTournamentParticipants(tournament.id);

    for (const p of participants) {
      pointsByUser.set(p.userId, isAnnual ? 80 : 25);
    }

    for (const m of matches) {
      if (m.playoffRound === 'R16') {
        if (m.player1Id) pointsByUser.set(m.player1Id, isAnnual ? 140 : 45);
        if (m.player2Id) pointsByUser.set(m.player2Id, isAnnual ? 140 : 45);
      }
      if (m.playoffRound === 'QF') {
        if (m.player1Id) pointsByUser.set(m.player1Id, isAnnual ? 200 : 75);
        if (m.player2Id) pointsByUser.set(m.player2Id, isAnnual ? 200 : 75);
      }
    }

    if (fourthId) pointsByUser.set(fourthId, isAnnual ? 350 : 110);
    if (thirdId) pointsByUser.set(thirdId, isAnnual ? 500 : 135);
    if (runnerUpId) pointsByUser.set(runnerUpId, isAnnual ? 700 : 180);
    pointsByUser.set(championId, isAnnual ? 1000 : 250);

    const updPoints = db.prepare(
      'UPDATE users SET season_points = season_points + ? WHERE id = ?'
    );
    for (const [uId, pts] of pointsByUser.entries()) {
      updPoints.run(pts, uId);
    }

    db.prepare(
      `
      UPDATE users
      SET tournaments_won = tournaments_won + 1,
          qualified_annual = CASE WHEN ? = 'MONTHLY' THEN 1 ELSE qualified_annual END
      WHERE id = ?
    `
    ).run(tournament.cupType, championId);

    if (tournament.cupType === 'MONTHLY') {
      const annualCup = db
        .prepare(
          "SELECT id, max_players FROM tournaments WHERE cup_type = 'ANNUAL' AND status = 'REGISTRATION' ORDER BY created_at DESC LIMIT 1"
        )
        .get() as { id: string; max_players: number } | undefined;

      if (annualCup) {
        const alreadyInAnnual = db
          .prepare(
            'SELECT id FROM participants WHERE tournament_id = ? AND user_id = ?'
          )
          .get(annualCup.id, championId);
        const currentCnt = db
          .prepare(
            'SELECT COUNT(*) AS cnt FROM participants WHERE tournament_id = ?'
          )
          .get(annualCup.id) as { cnt: number };

        if (
          !alreadyInAnnual &&
          Number(currentCnt.cnt) < Number(annualCup.max_players)
        ) {
          db.prepare(
            `
            INSERT INTO participants (
              id, tournament_id, user_id, slot_number, seed_pot, payment_status, registered_at
            ) VALUES (?, ?, ?, ?, 1, 'FREE', ?)
          `
          ).run(
            uid('prt'),
            annualCup.id,
            championId,
            Number(currentCnt.cnt) + 1,
            new Date().toISOString()
          );
        }
      }
    }

    db.prepare(
      "UPDATE tournaments SET status = 'COMPLETED', pickem_locked = 1, champion_user_id = ? WHERE id = ?"
    ).run(championId, tournament.id);

    const res = getTournamentBySlugOrId(tournament.id);
    if (!res) throw new Error('Помилка оновлення статусу турніру.');
    return res;
  });

  emitRealtimeEvent('tournament:update', { tournamentId: updated.id });
  return updated;
}

export function getPlayerProfileByNicknameOrId(
  nicknameOrId: string
): PlayerProfileData | null {
  const db = getDb();
  const readyMap = getActiveReadyMap();
  const decoded = decodeURIComponent(nicknameOrId).trim();
  const row = db
    .prepare(
      'SELECT * FROM users WHERE LOWER(nickname) = LOWER(?) OR id = ? LIMIT 1'
    )
    .get(decoded, decoded);
  if (!row) return null;

  const user = mapUserRow(row, readyMap);
  const leaderboard = getLeaderboard();
  const rankIdx = leaderboard.findIndex((u) => u.id === user.id);
  const nationalRank = rankIdx >= 0 ? rankIdx + 1 : leaderboard.length + 1;

  const partRows = db
    .prepare(
      `
      SELECT
        p.id AS participant_id,
        p.slot_number,
        p.seed_pot,
        p.assigned_club_id,
        p.group_name,
        p.playoff_seed_label,
        t.id AS tournament_id,
        t.slug AS tournament_slug,
        t.title AS tournament_title,
        t.subtitle AS tournament_subtitle,
        t.cup_type,
        t.format,
        t.game_mode,
        t.status,
        t.prize_pool_uah,
        t.month_label,
        t.start_date,
        t.champion_user_id
      FROM participants p
      JOIN tournaments t ON t.id = p.tournament_id
      WHERE p.user_id = ?
      ORDER BY t.start_date DESC
    `
    )
    .all(user.id);

  const matchRows = db
    .prepare(
      `
      SELECT m.id, m.tournament_id, t.title AS tournament_title, t.slug AS tournament_slug
      FROM matches m
      JOIN tournaments t ON t.id = m.tournament_id
      WHERE m.player1_id = ? OR m.player2_id = ?
      ORDER BY
        CASE m.stage WHEN 'PLAYOFF' THEN 0 ELSE 1 END ASC,
        m.round_number DESC,
        m.match_order ASC
    `
    )
    .all(user.id, user.id);

  const cachedByTournament = new Map<string, Map<string, Match>>();
  const matches: Match[] = [];

  for (const mr of matchRows) {
    const tId = String(mr.tournament_id);
    if (!cachedByTournament.has(tId)) {
      cachedByTournament.set(
        tId,
        new Map(getTournamentMatches(tId).map((tm) => [tm.id, tm]))
      );
    }
    const hydrated = cachedByTournament.get(tId)?.get(String(mr.id));
    if (hydrated) {
      matches.push({
        ...hydrated,
        tournamentTitle: String(mr.tournament_title),
        tournamentSlug: String(mr.tournament_slug),
      });
    }
  }

  const participations: PlayerTournamentParticipation[] = partRows.map((r) => {
    const tId = String(r.tournament_id);
    const tMatches = matches.filter((m) => m.tournamentId === tId);
    const isChampion =
      r.champion_user_id !== null && String(r.champion_user_id) === user.id;
    const slotNum = r.slot_number !== null ? Number(r.slot_number) : null;
    let stageReachedLabel = slotNum ? `Капсула #${String(slotNum).padStart(2, '0')}` : 'Учасник';

    if (isChampion) {
      stageReachedLabel = '🏆 Чемпіон Кубка';
    } else if (tMatches.some((m) => m.playoffRound === 'FINAL')) {
      stageReachedLabel = '👑 Фіналіст';
    } else if (tMatches.some((m) => m.playoffRound === 'SF' || m.playoffRound === 'THIRD')) {
      stageReachedLabel = '⚔️ Півфінал 1/2';
    } else if (tMatches.some((m) => m.playoffRound === 'QF')) {
      stageReachedLabel = '⚡ Чвертьфінал 1/4';
    } else if (tMatches.some((m) => m.playoffRound === 'R16')) {
      stageReachedLabel = '1/8 Фіналу';
    } else if (r.group_name) {
      stageReachedLabel = `Група ${String(r.group_name)}`;
    }

    return {
      participantId: String(r.participant_id),
      tournamentId: tId,
      tournamentSlug: String(r.tournament_slug),
      tournamentTitle: String(r.tournament_title),
      tournamentSubtitle: String(r.tournament_subtitle),
      cupType: String(r.cup_type) as CupType,
      format: String(r.format || 'UCL_SWISS') as TournamentFormat,
      gameMode: String(r.game_mode) as GameMode,
      status: String(r.status) as TournamentStatus,
      prizePoolUah: Number(r.prize_pool_uah),
      monthLabel: String(r.month_label),
      startDate: String(r.start_date),
      slotNumber: slotNum,
      seedPot: r.seed_pot !== null ? Number(r.seed_pot) : null,
      groupName: r.group_name ? String(r.group_name) : null,
      playoffSeedLabel: r.playoff_seed_label
        ? String(r.playoff_seed_label)
        : null,
      club: getClubById(r.assigned_club_id ? String(r.assigned_club_id) : null),
      isChampion,
      stageReachedLabel,
    };
  });

  return {
    user,
    nationalRank,
    totalRankedPlayers: leaderboard.length,
    participations,
    matches,
  };
}

export function getActiveMatchForUser(
  userId: string
): (Match & { tournamentSlug: string; tournamentTitle: string }) | null {
  const db = getDb();
  const row = db
    .prepare(
      `
      SELECT m.id, m.tournament_id, t.slug AS tournament_slug, t.title AS tournament_title
      FROM matches m
      JOIN tournaments t ON t.id = m.tournament_id
      WHERE (m.player1_id = ? OR m.player2_id = ?)
        AND m.player1_id IS NOT NULL
        AND m.player2_id IS NOT NULL
        AND m.status != 'COMPLETED'
      ORDER BY
        CASE m.status
          WHEN 'DISPUTED' THEN 0
          WHEN 'PENDING_CONFIRM' THEN 1
          WHEN 'SCHEDULED' THEN 2
          ELSE 3
        END ASC,
        CASE m.stage WHEN 'PLAYOFF' THEN 0 ELSE 1 END ASC,
        m.round_number ASC,
        m.match_order ASC
      LIMIT 1
    `
    )
    .get(userId, userId);

  if (!row) return null;
  const tMatches = getTournamentMatches(String(row.tournament_id));
  const found = tMatches.find((tm) => tm.id === String(row.id));
  if (!found) return null;
  return {
    ...found,
    tournamentSlug: String(row.tournament_slug),
    tournamentTitle: String(row.tournament_title),
  };
}

export function updateUserProfile(
  targetUserId: string,
  input: {
    fullName?: string;
    city?: string;
    platform?: PlatformType;
    eaId?: string;
    telegram?: string;
    payoutCard?: string;
    avatarColor?: string;
    avatarUrl?: string;
    onboardingDone?: boolean;
    newPassword?: string;
  }
): User {
  const db = getDb();
  return runInTransaction(db, () => {
    const existing = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(targetUserId);
    if (!existing) {
      throw new Error('Профіль гравця не знайдено.');
    }

    const fullName =
      input.fullName !== undefined
        ? input.fullName.trim() || String(existing.nickname)
        : String(existing.full_name || '');
    const city =
      input.city !== undefined && input.city.trim()
        ? input.city.trim()
        : String(existing.city || 'Київ');
    const platform: PlatformType =
      input.platform && ['PS5', 'PC', 'XBOX'].includes(input.platform)
        ? input.platform
        : (String(existing.platform || 'PS5') as PlatformType);
    const eaId =
      input.eaId !== undefined ? input.eaId.trim() : String(existing.ea_id || '');
    if (!eaId) {
      throw new Error('Вкажіть ваш EA ID для запрошень у матч.');
    }

    let telegram =
      input.telegram !== undefined
        ? input.telegram.trim()
        : String(existing.telegram || '');
    if (!telegram) {
      telegram = `@${String(existing.nickname).toLowerCase()}`;
    } else if (!telegram.startsWith('@')) {
      telegram = `@${telegram}`;
    }

    const payoutCard =
      input.payoutCard !== undefined
        ? input.payoutCard.trim()
        : String(existing.payout_card || '');
    const avatarColor =
      input.avatarColor !== undefined && input.avatarColor.trim()
        ? input.avatarColor.trim()
        : String(existing.avatar_color || '#00F59B');

    let avatarUrl =
      input.avatarUrl !== undefined
        ? input.avatarUrl.trim()
        : String(existing.avatar_url || '');
    if (avatarUrl.startsWith('data:image/')) {
      avatarUrl = saveUploadedImage(avatarUrl, 'avatars').publicUrl;
    }

    const onboardingDone =
      input.onboardingDone !== undefined
        ? input.onboardingDone
          ? 1
          : 0
        : 1;

    if (input.newPassword && input.newPassword.trim()) {
      if (input.newPassword.trim().length < 5) {
        throw new Error('Новий пароль має містити щонайменше 5 символів.');
      }
      db.prepare(
        `
        UPDATE users
        SET full_name = ?, city = ?, platform = ?, ea_id = ?, telegram = ?,
            payout_card = ?, avatar_color = ?, avatar_url = ?, onboarding_done = ?, password_hash = ?
        WHERE id = ?
      `
      ).run(
        fullName,
        city,
        platform,
        eaId,
        telegram,
        payoutCard,
        avatarColor,
        avatarUrl,
        onboardingDone,
        hashPassword(input.newPassword.trim()),
        targetUserId
      );
    } else {
      db.prepare(
        `
        UPDATE users
        SET full_name = ?, city = ?, platform = ?, ea_id = ?, telegram = ?,
            payout_card = ?, avatar_color = ?, avatar_url = ?, onboarding_done = ?
        WHERE id = ?
      `
      ).run(
        fullName,
        city,
        platform,
        eaId,
        telegram,
        payoutCard,
        avatarColor,
        avatarUrl,
        onboardingDone,
        targetUserId
      );
    }

    const updated = db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(targetUserId)!;
    return mapUserRow(updated, getActiveReadyMap());
  });
}

export function unregisterPlayerFromTournament(
  tournamentId: string,
  targetUserId: string,
  actor: User
): void {
  const db = getDb();
  runInTransaction(db, () => {
    const tournament = getTournamentBySlugOrId(tournamentId);
    if (!tournament) throw new Error('Турнір не знайдено.');

    const isAdmin = isPrivilegedRole(actor.role);
    const isSelf = actor.id === targetUserId;
    if (!isAdmin && !isSelf) {
      throw new Error('Ви можете скасувати лише власну бронь крісла.');
    }

    if (
      tournament.status !== 'REGISTRATION' &&
      !(isAdmin && tournament.status === 'CLUB_DRAW')
    ) {
      throw new Error(
        'Скасування участі можливе лише до початку основного етапу.'
      );
    }

    const res = db
      .prepare(
        'DELETE FROM participants WHERE tournament_id = ? AND user_id = ?'
      )
      .run(tournament.id, targetUserId);
    if (Number(res.changes) === 0) {
      throw new Error('Учасника не знайдено у списку цього турніру.');
    }
  });
  emitRealtimeEvent('tournament:update', { tournamentId });
}

export function updateTournamentDetails(
  tournamentId: string,
  input: {
    title: string;
    subtitle: string;
    format?: TournamentFormat;
    prizePoolUah: number;
    entryFeeUah: number;
    maxPlayers: number;
    swissRounds?: number;
    qualifiersCount?: number;
    playoffSeriesFormat?: SeriesFormat;
    finalSeriesFormat?: SeriesFormat;
    monthLabel: string;
    startDate: string;
    rulesNote: string;
    clubPool?: ClubPoolType;
    equal95Ovr?: boolean;
  }
): Tournament {
  const db = getDb();
  const res = runInTransaction(db, () => {
    const existing = getTournamentBySlugOrId(tournamentId);
    if (!existing) throw new Error('Турнір не знайдено.');

    if (input.entryFeeUah < 0 || input.entryFeeUah > EA_MAX_ENTRY_FEE_UAH) {
      throw new Error(
        `Стартовий внесок не може перевищувати ${EA_MAX_ENTRY_FEE_UAH} ₴.`
      );
    }

    const defaultPrizes =
      existing.cupType === 'ANNUAL'
        ? ANNUAL_DEFAULT_PRIZES
        : MONTHLY_DEFAULT_PRIZES;
    const defaultSum =
      defaultPrizes.reduce((acc, p) => acc + p.amountUah, 0) || 1;
    const ratio = input.prizePoolUah / defaultSum;
    const scaledPrizes: PrizeTier[] = defaultPrizes.map((p) => ({
      ...p,
      amountUah: Math.round((p.amountUah * ratio) / 50) * 50,
    }));

    db.prepare(
      `
      UPDATE tournaments
      SET title = ?, subtitle = ?, format = ?, prize_pool_uah = ?, entry_fee_uah = ?,
          max_players = ?, swiss_rounds = ?, qualifiers_count = ?,
          playoff_series_format = ?, final_series_format = ?,
          month_label = ?, start_date = ?, rules_note = ?,
          club_pool = ?, equal_95_ovr = ?, prize_breakdown_json = ?
      WHERE id = ?
    `
    ).run(
      input.title.trim() || existing.title,
      input.subtitle.trim() || existing.subtitle,
      input.format ?? existing.format,
      input.prizePoolUah,
      input.entryFeeUah,
      Math.min(128, Math.max(4, Math.floor(input.maxPlayers || existing.maxPlayers))),
      input.swissRounds ?? existing.swissRounds,
      input.qualifiersCount ?? existing.qualifiersCount,
      input.playoffSeriesFormat ?? existing.playoffSeriesFormat,
      input.finalSeriesFormat ?? existing.finalSeriesFormat,
      input.monthLabel.trim() || existing.monthLabel,
      input.startDate || existing.startDate,
      input.rulesNote.trim() || existing.rulesNote,
      input.clubPool ?? existing.clubPool,
      input.equal95Ovr !== undefined
        ? input.equal95Ovr
          ? 1
          : 0
        : existing.equal95Ovr
          ? 1
          : 0,
      JSON.stringify(scaledPrizes),
      existing.id
    );

    return getTournamentBySlugOrId(existing.id)!;
  });

  emitRealtimeEvent('tournament:update', { tournamentId: res.id });
  return res;
}

export function deleteTournament(tournamentId: string): void {
  const db = getDb();
  runInTransaction(db, () => {
    const existing = getTournamentBySlugOrId(tournamentId);
    if (!existing) throw new Error('Турнір не знайдено.');
    db.prepare('DELETE FROM tournaments WHERE id = ?').run(existing.id);
  });
  emitRealtimeEvent('tournament:update', { tournamentId });
}

export function checkInMatch(matchId: string, actor: User): void {
  const db = getDb();
  const tournamentId = runInTransaction(db, () => {
    const row = db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId);
    if (!row) throw new Error('Матч не знайдено.');
    if (String(row.status) === 'COMPLETED') {
      throw new Error('Матч вже завершено.');
    }

    const p1Id = row.player1_id ? String(row.player1_id) : null;
    const p2Id = row.player2_id ? String(row.player2_id) : null;
    const now = new Date().toISOString();

    if (actor.id === p1Id) {
      db.prepare(
        'UPDATE matches SET p1_checked_in_at = COALESCE(p1_checked_in_at, ?), updated_at = ? WHERE id = ?'
      ).run(now, now, matchId);
    } else if (actor.id === p2Id) {
      db.prepare(
        'UPDATE matches SET p2_checked_in_at = COALESCE(p2_checked_in_at, ?), updated_at = ? WHERE id = ?'
      ).run(now, now, matchId);
    } else {
      throw new Error(
        'Підтвердити готовність можуть лише учасники цього матчу.'
      );
    }
    return String(row.tournament_id);
  });

  setPlayerReadyStatus({
    userId: actor.id,
    tournamentId,
    durationMinutes: 45,
    note: 'Check-In у кімнаті матчу',
  });
  emitRealtimeEvent('match:update', { tournamentId, matchId });
}

export function awardTechnicalWin(params: {
  matchId: string;
  winnerSlot: 1 | 2;
  actor: User;
  reason?: string;
}): void {
  const { matchId, winnerSlot, actor, reason } = params;
  if (!isPrivilegedRole(actor.role)) {
    throw new Error(
      'Присудити технічну перемогу (ТП 3:0) може лише Головний Арбітр.'
    );
  }
  const s1 = winnerSlot === 1 ? 3 : 0;
  const s2 = winnerSlot === 2 ? 3 : 0;
  const note =
    reason?.trim() ||
    'Технічна перемога (ТП 3:0) за неявку суперника або порушення регламенту';

  submitMatchResult({
    matchId,
    actor,
    score1: s1,
    score2: s2,
    penalties1: null,
    penalties2: null,
    adminNote: note,
    instantConfirm: true,
    isTechnicalForfeit: true,
  });
}

export function cleanDemoDataForRelease(
  mode: 'keep_cups' | 'full_wipe'
): { message: string } {
  const db = getDb();
  const res = runInTransaction(db, () => {
    db.exec('DELETE FROM match_games');
    db.exec('DELETE FROM matches');
    db.exec('DELETE FROM ready_queue');
    db.exec('DELETE FROM pickem_brackets');
    db.exec(
      "DELETE FROM participants WHERE user_id IN (SELECT id FROM users WHERE role = 'PLAYER' AND email LIKE '%@cyberliga.ua')"
    );
    db.exec(
      "DELETE FROM users WHERE role = 'PLAYER' AND email LIKE '%@cyberliga.ua'"
    );

    if (mode === 'full_wipe') {
      db.exec('DELETE FROM participants');
      db.exec('DELETE FROM tournaments');
      return {
        message:
          'Тестові боти та кубки очищено! Реальні профілі гравців та Головного Судді збережено (без примусового ре-сіду!).',
      };
    }

    db.exec(
      "UPDATE tournaments SET status = 'REGISTRATION', champion_user_id = NULL"
    );
    db.exec(
      'UPDATE participants SET seed_pot = NULL, assigned_club_id = NULL, group_name = NULL, playoff_seed_label = NULL'
    );
    return {
      message:
        'Згенерованих демо-ботів очищено, турніри переведено у режим відкритого набору.',
    };
  });
  emitRealtimeEvent('tournament:update');
  return res;
}

export function restoreDemoSeedData(): { message: string } {
  const db = getDb();
  const res = runInTransaction(db, () => {
    const customUsers = db
      .prepare(
        "SELECT * FROM users WHERE id != 'usr_admin' AND id NOT LIKE 'usr_p%' AND email NOT LIKE '%@cyberliga.ua' AND email NOT LIKE '%@bunker.ua'"
      )
      .all();

    db.exec('DELETE FROM match_games');
    db.exec('DELETE FROM matches');
    db.exec('DELETE FROM ready_queue');
    db.exec('DELETE FROM pickem_brackets');
    db.exec('DELETE FROM jar_donations');
    db.exec('DELETE FROM jar_state');
    db.exec('DELETE FROM participants');
    db.exec('DELETE FROM tournaments');
    db.exec('DELETE FROM users');

    seedDatabaseV2(db);

    const reinsertUser = db.prepare(`
      INSERT OR IGNORE INTO users (
        id, nickname, full_name, email, password_hash, telegram_id, telegram_username, telegram_chat_id,
        city, platform, ea_id, telegram, role, badge, elo_rating, season_points,
        wins, draws, losses, goals_for, goals_against, tournaments_won, qualified_annual,
        avatar_color, avatar_url, payout_card, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const u of customUsers) {
      reinsertUser.run(
        u.id,
        u.nickname,
        u.full_name,
        u.email,
        u.password_hash,
        u.telegram_id ?? null,
        u.telegram_username || '',
        u.telegram_chat_id ?? null,
        u.city,
        u.platform,
        u.ea_id,
        u.telegram,
        u.role,
        u.badge || 'NONE',
        u.elo_rating ?? 1200,
        u.season_points,
        u.wins,
        u.draws,
        u.losses,
        u.goals_for,
        u.goals_against,
        u.tournaments_won,
        u.qualified_annual,
        u.avatar_color,
        u.avatar_url || '',
        u.payout_card || '',
        u.created_at
      );
    }

    return {
      message:
        'Дані БУНКЕР АРЕНИ 2.0 (Турнір #1 Плей-офф, 3D-Трибуна Турніру #2 та Банка ЗСУ) відновлено!',
    };
  });
  emitRealtimeEvent('tournament:update');
  return res;
}
