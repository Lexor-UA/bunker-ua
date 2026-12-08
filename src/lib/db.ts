import os from 'node:os';
import path from 'node:path';
import { getDataRootDir } from './media-storage';
import { seedDatabaseV2 } from './seed';

export interface SqliteStatement {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  run(...params: any[]): {
    changes: number | bigint;
    lastInsertRowid: number | bigint;
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  get(...params: any[]): Record<string, unknown> | undefined;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  all(...params: any[]): Record<string, unknown>[];
}

export interface SqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
}

type NodeWithBuiltin = typeof process & {
  getBuiltinModule: (id: string) => {
    DatabaseSync: new (filename: string) => SqliteDatabase;
  };
};

declare global {
  // eslint-disable-next-line no-var
  var __bunkerDbV2: SqliteDatabase | undefined;
}

function initSchemaV2(db: SqliteDatabase) {
  db.exec(`
    PRAGMA busy_timeout = 15000;
    PRAGMA foreign_keys = ON;
  `);
  try {
    db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
    `);
  } catch {
    // Another worker is concurrently enabling WAL mode
  }

  runInTransaction(db, () => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      nickname TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL DEFAULT '',
      email TEXT UNIQUE,
      password_hash TEXT,
      telegram_id INTEGER UNIQUE,
      telegram_username TEXT NOT NULL DEFAULT '',
      telegram_chat_id TEXT,
      city TEXT NOT NULL DEFAULT 'Київ',
      platform TEXT NOT NULL DEFAULT 'PS5',
      ea_id TEXT NOT NULL DEFAULT '',
      telegram TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'PLAYER',
      badge TEXT NOT NULL DEFAULT 'NONE',
      elo_rating INTEGER NOT NULL DEFAULT 1200,
      season_points INTEGER NOT NULL DEFAULT 0,
      wins INTEGER NOT NULL DEFAULT 0,
      draws INTEGER NOT NULL DEFAULT 0,
      losses INTEGER NOT NULL DEFAULT 0,
      goals_for INTEGER NOT NULL DEFAULT 0,
      goals_against INTEGER NOT NULL DEFAULT 0,
      tournaments_won INTEGER NOT NULL DEFAULT 0,
      qualified_annual INTEGER NOT NULL DEFAULT 0,
      telemetry_games INTEGER NOT NULL DEFAULT 0,
      avg_xg REAL NOT NULL DEFAULT 0,
      avg_possession REAL NOT NULL DEFAULT 50,
      avg_pass_acc REAL NOT NULL DEFAULT 84,
      total_donated_kopiyky INTEGER NOT NULL DEFAULT 0,
      onboarding_done INTEGER NOT NULL DEFAULT 1,
      avatar_color TEXT NOT NULL DEFAULT '#00F59B',
      avatar_url TEXT NOT NULL DEFAULT '',
      payout_card TEXT NOT NULL DEFAULT '',
      last_seen_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tournaments (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL,
      cup_type TEXT NOT NULL DEFAULT 'MONTHLY',
      format TEXT NOT NULL DEFAULT 'UCL_SWISS',
      game_mode TEXT NOT NULL DEFAULT 'ULTIMATE_TEAM',
      club_pool TEXT NOT NULL DEFAULT 'NONE',
      equal_95_ovr INTEGER NOT NULL DEFAULT 0,
      prize_pool_uah INTEGER NOT NULL DEFAULT 0,
      entry_fee_uah INTEGER NOT NULL DEFAULT 10,
      max_players INTEGER NOT NULL DEFAULT 24,
      swiss_rounds INTEGER NOT NULL DEFAULT 5,
      qualifiers_count INTEGER NOT NULL DEFAULT 8,
      playoff_series_format TEXT NOT NULL DEFAULT 'BO3',
      final_series_format TEXT NOT NULL DEFAULT 'BO3',
      auto_confirm_minutes INTEGER NOT NULL DEFAULT 30,
      pickem_locked INTEGER NOT NULL DEFAULT 0,
      group_size INTEGER NOT NULL DEFAULT 4,
      status TEXT NOT NULL DEFAULT 'REGISTRATION',
      season_year INTEGER NOT NULL DEFAULT 2026,
      month_label TEXT NOT NULL,
      start_date TEXT NOT NULL,
      rules_note TEXT NOT NULL,
      prize_breakdown_json TEXT NOT NULL,
      champion_user_id TEXT REFERENCES users(id),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS participants (
      id TEXT PRIMARY KEY,
      tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      slot_number INTEGER NOT NULL DEFAULT 1,
      seed_pot INTEGER,
      assigned_club_id TEXT,
      group_name TEXT,
      playoff_seed_label TEXT,
      payment_status TEXT NOT NULL DEFAULT 'FREE',
      registered_at TEXT NOT NULL,
      UNIQUE(tournament_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS matches (
      id TEXT PRIMARY KEY,
      tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
      stage TEXT NOT NULL,
      group_name TEXT,
      round_number INTEGER NOT NULL DEFAULT 1,
      playoff_round TEXT,
      match_order INTEGER NOT NULL DEFAULT 1,
      series_format TEXT NOT NULL DEFAULT 'BO1',
      player1_id TEXT REFERENCES users(id),
      player2_id TEXT REFERENCES users(id),
      score1 INTEGER,
      score2 INTEGER,
      penalties1 INTEGER,
      penalties2 INTEGER,
      winner_id TEXT REFERENCES users(id),
      status TEXT NOT NULL DEFAULT 'SCHEDULED',
      submitted_by_id TEXT REFERENCES users(id),
      auto_confirm_at TEXT,
      proof_image_url TEXT,
      ai_verification_status TEXT NOT NULL DEFAULT 'NONE',
      ai_confidence REAL,
      ai_summary_json TEXT,
      dispute_reason TEXT,
      dispute_image_url TEXT,
      ai_arbiter_verdict_json TEXT,
      admin_note TEXT,
      p1_checked_in_at TEXT,
      p2_checked_in_at TEXT,
      next_match_id TEXT,
      next_match_slot INTEGER,
      loser_next_match_id TEXT,
      loser_next_match_slot INTEGER,
      stream_url TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS match_games (
      id TEXT PRIMARY KEY,
      match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
      game_number INTEGER NOT NULL DEFAULT 1,
      p1_goals INTEGER NOT NULL,
      p2_goals INTEGER NOT NULL,
      p1_penalties INTEGER,
      p2_penalties INTEGER,
      winner_id TEXT REFERENCES users(id),
      submitted_by_id TEXT REFERENCES users(id),
      proof_image_path TEXT,
      proof_image_sha256 TEXT UNIQUE,
      p1_xg REAL,
      p2_xg REAL,
      p1_shots INTEGER,
      p2_shots INTEGER,
      p1_possession INTEGER,
      p2_possession INTEGER,
      p1_pass_acc INTEGER,
      p2_pass_acc INTEGER,
      p1_red_cards INTEGER NOT NULL DEFAULT 0,
      p2_red_cards INTEGER NOT NULL DEFAULT 0,
      ai_confidence REAL,
      raw_ai_json TEXT,
      created_at TEXT NOT NULL,
      UNIQUE(match_id, game_number)
    );

    CREATE TABLE IF NOT EXISTS ready_queue (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      last_ping_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS jar_state (
      send_id TEXT PRIMARY KEY,
      mono_jar_account_id TEXT,
      title TEXT NOT NULL,
      balance_kopiyky INTEGER NOT NULL DEFAULT 214500,
      goal_kopiyky INTEGER NOT NULL DEFAULT 1000000,
      donors_count INTEGER NOT NULL DEFAULT 18,
      sync_mode TEXT NOT NULL DEFAULT 'FALLBACK',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS jar_donations (
      id TEXT PRIMARY KEY,
      send_id TEXT NOT NULL REFERENCES jar_state(send_id),
      tournament_id TEXT REFERENCES tournaments(id) ON DELETE SET NULL,
      matched_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      amount_kopiyky INTEGER NOT NULL,
      comment_text TEXT NOT NULL DEFAULT '',
      donated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pickem_brackets (
      id TEXT PRIMARY KEY,
      tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      picks_json TEXT NOT NULL,
      points_earned INTEGER NOT NULL DEFAULT 0,
      correct_picks INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      UNIQUE(tournament_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS open_challenges (
      id TEXT PRIMARY KEY,
      challenger_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      accepted_by_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      platform TEXT NOT NULL DEFAULT 'PS5',
      game_mode TEXT NOT NULL DEFAULT 'ULTIMATE_TEAM',
      elo_min INTEGER NOT NULL DEFAULT 1000,
      elo_max INTEGER NOT NULL DEFAULT 1900,
      note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'OPEN',
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_v2_participants_trn ON participants(tournament_id);
    CREATE INDEX IF NOT EXISTS idx_v2_matches_trn ON matches(tournament_id);
    CREATE INDEX IF NOT EXISTS idx_v2_matches_status ON matches(status);
    CREATE INDEX IF NOT EXISTS idx_v2_games_match ON match_games(match_id);
    CREATE INDEX IF NOT EXISTS idx_v2_ready_exp ON ready_queue(expires_at);
    CREATE INDEX IF NOT EXISTS idx_open_challenges_status ON open_challenges(status, expires_at);
  `);

  // Strictly run initial seed ONCE using versioned schema_migrations (zero data-wipe bugs!)
  const seedApplied = db
    .prepare("SELECT version FROM schema_migrations WHERE version = 'v2_initial_seed'")
    .get();

  if (!seedApplied) {
    seedDatabaseV2(db);
    db.prepare(
      "INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES ('v2_initial_seed', ?)"
    ).run(new Date().toISOString());
  }

  const cap128Applied = db
    .prepare("SELECT version FROM schema_migrations WHERE version = 'v2_128_pods_capacity'")
    .get();
  if (!cap128Applied) {
    db.prepare(
      "UPDATE tournaments SET max_players = 128, swiss_rounds = 7, qualifiers_count = 16 WHERE id = 'trn_nov_2026' AND status = 'REGISTRATION' AND max_players < 128"
    ).run();
    db.prepare(
      "INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES ('v2_128_pods_capacity', ?)"
    ).run(new Date().toISOString());
  }

  const v3Applied = db
    .prepare("SELECT version FROM schema_migrations WHERE version = 'v3_audit_fixes_and_challenges_2026_12'")
    .get();
  if (!v3Applied) {
    const nowIso = new Date().toISOString();
    const exp24h = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    // Fix inverted Group C seeds (Elaizer 13 pts = C1, BRS_Hasfer23 7 pts = C2)
    db.prepare(
      "UPDATE participants SET playoff_seed_label = 'C1' WHERE tournament_id = 'trn_oct_2026' AND user_id = 'usr_p10'"
    ).run();
    db.prepare(
      "UPDATE participants SET playoff_seed_label = 'C2' WHERE tournament_id = 'trn_oct_2026' AND user_id = 'usr_p9'"
    ).run();
    db.prepare(
      "UPDATE users SET full_name = 'КЛУБ • Півфіналіст (C1)' WHERE id = 'usr_p10'"
    ).run();
    db.prepare(
      "UPDATE users SET full_name = 'КЛУБ • Півфіналіст (C2)' WHERE id = 'usr_p9'"
    ).run();

    // Clarify tournament 1 & 2 rules_note to align with actual engine settings (7 rounds UCL Swiss + Top-16 BO3)
    db.prepare(
      "UPDATE tournaments SET rules_note = ? WHERE id = 'trn_oct_2026'"
    ).run(
      '5 груп (2 кола) • Переможці груп A1–E1 + 3 найкращі 2-гі місця за очками та рейтингом виходять у 1/4 фіналу • 100% внесків на Банку ЗСУ (Project Ukraine) • Нагорода від воїнів ЗСУ 🎖️'
    );
    db.prepare(
      "UPDATE tournaments SET rules_note = ? WHERE id = 'trn_nov_2026'"
    ).run(
      'Швейцарська система ЛЧ (7 турів без вильоту) • ТОП-16 виходять у Плей-офф BO3 • Персональні 3D Кібер-Капсули #001–#128 • AI Auto-VAR верифікація фото'
    );

    const insertChallenge = db.prepare(`
      INSERT OR IGNORE INTO open_challenges (
        id, challenger_id, accepted_by_id, platform, game_mode, elo_min, elo_max, note, status, expires_at, created_at
      ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, 'OPEN', ?, ?)
    `);
    insertChallenge.run(
      'chl_seed_1',
      'usr_p1',
      'PS5',
      'ULTIMATE_TEAM',
      1250,
      1900,
      'Шукаю сильний спаринг 1v1 FUT перед Гранд-Фіналом (BO1/BO3)',
      exp24h,
      nowIso
    );
    insertChallenge.run(
      'chl_seed_2',
      'usr_p13',
      'ANY',
      'ULTIMATE_TEAM',
      1150,
      1650,
      'Cross-Play спаринг 1v1 • перевірка тактики під Swiss ЛЧ',
      exp24h,
      nowIso
    );
    insertChallenge.run(
      'chl_seed_3',
      'usr_p2',
      'PS5',
      'KICKOFF_CLUB_DRAFT',
      1050,
      1550,
      'Швидкий матч 95 OVR Kick-Off (6 хв тайм), хто біля консолі?',
      exp24h,
      nowIso
    );

    db.prepare(
      "INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES ('v3_audit_fixes_and_challenges_2026_12', ?)"
    ).run(nowIso);
  }

  const v4Applied = db
    .prepare("SELECT version FROM schema_migrations WHERE version = 'v4_pure_1v1_duels_and_match_chat'")
    .get();
  if (!v4Applied) {
    const nowIso = new Date().toISOString();
    const existingCols = new Set(
      db
        .prepare('PRAGMA table_info(open_challenges)')
        .all()
        .map((c) => String(c.name))
    );

    const alterCols: Array<[string, string]> = [
      ['is_ranked', 'INTEGER NOT NULL DEFAULT 1'],
      ['series_format', "TEXT NOT NULL DEFAULT 'BO1'"],
      ['target_opponent_id', 'TEXT'],
      ['score1', 'INTEGER'],
      ['score2', 'INTEGER'],
      ['submitted_by_id', 'TEXT'],
      ['winner_id', 'TEXT'],
      ['proof_image_url', 'TEXT'],
      ['elo_delta', 'INTEGER'],
      ['completed_at', 'TEXT'],
    ];
    for (const [colName, colDef] of alterCols) {
      if (!existingCols.has(colName)) {
        db.exec(`ALTER TABLE open_challenges ADD COLUMN ${colName} ${colDef}`);
      }
    }

    db.exec(`
      CREATE TABLE IF NOT EXISTS match_messages (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
        sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        body TEXT NOT NULL,
        is_quick_ping INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_match_messages_match ON match_messages(match_id, created_at);
    `);

    db.prepare(
      "UPDATE open_challenges SET is_ranked = 1, series_format = 'BO3' WHERE id = 'chl_seed_1'"
    ).run();
    db.prepare(
      "UPDATE open_challenges SET is_ranked = 1, series_format = 'BO1' WHERE id = 'chl_seed_2'"
    ).run();
    db.prepare(
      "UPDATE open_challenges SET is_ranked = 0, series_format = 'BO1' WHERE id = 'chl_seed_3'"
    ).run();

    db.prepare(
      "INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES ('v4_pure_1v1_duels_and_match_chat', ?)"
    ).run(nowIso);
  }
  });
}

export function getDb(): SqliteDatabase {
  if (global.__bunkerDbV2) {
    return global.__bunkerDbV2;
  }

  const rootDir = getDataRootDir();
  const dbPath = path.join(rootDir, 'bunker_v2.db');
  const sqlite = (process as NodeWithBuiltin).getBuiltinModule('node:sqlite');
  let db: SqliteDatabase;
  try {
    db = new sqlite.DatabaseSync(dbPath);
  } catch {
    db = new sqlite.DatabaseSync(path.join(os.tmpdir(), 'bunker_v2.db'));
  }

  initSchemaV2(db);
  global.__bunkerDbV2 = db;
  return db;
}

export function runInTransaction<T>(db: SqliteDatabase, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
