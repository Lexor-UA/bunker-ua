import type { SqliteDatabase } from './db';
import { hashPassword } from './crypto-utils';
import { ANNUAL_DEFAULT_PRIZES, MONTHLY_DEFAULT_PRIZES } from './constants';
import type { PlatformType, UserBadge } from './types';

export function seedDatabaseV2(db: SqliteDatabase) {
  const now = new Date().toISOString();
  const seedTs = '2026-11-07T12:00:00.000Z';

  const adminEmail = (
    process.env.ADMIN_EMAIL || 'admin@cyberliga.ua'
  ).toLowerCase();
  const adminPassword = process.env.ADMIN_INITIAL_PASSWORD || 'admin123';
  const adminHash = hashPassword(adminPassword);
  const playerHash = hashPassword('player123');

  const insertUser = db.prepare(`
    INSERT INTO users (
      id, nickname, full_name, email, password_hash, city, platform, ea_id, telegram,
      role, badge, elo_rating, season_points, wins, draws, losses, goals_for, goals_against,
      tournaments_won, qualified_annual, telemetry_games, avg_xg, avg_possession, avg_pass_acc,
      total_donated_kopiyky, onboarding_done, avatar_color, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Організатор / Головний Арбітр БУНКЕР UA
  insertUser.run(
    'usr_admin',
    'ChiefReferee_UA',
    'Організатор БУНКЕР UA',
    adminEmail,
    adminHash,
    'Київ',
    'PS5',
    'Bunker_Ref_UA',
    '@bunker_admin',
    'OWNER',
    'BROTHERS_CLUB',
    1500,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    50,
    86,
    50000,
    1,
    '#F5C451',
    seedTs
  );

  // Реальні 18 учасників Благодійного Турніру #1 на підтримку ЗСУ (Групи A, B, C, D, E)
  const realPlayers: Array<{
    id: string;
    nickname: string;
    fullName: string;
    email: string;
    city: string;
    platform: PlatformType;
    eaId: string;
    telegram: string;
    badge: UserBadge;
    elo: number;
    pts: number;
    w: number;
    d: number;
    l: number;
    gf: number;
    ga: number;
    xg: number;
    poss: number;
    passAcc: number;
    donatedKop: number;
    color: string;
  }> = [
    // ГРУПА A
    {
      id: 'usr_p1',
      nickname: 'BRS_Nederfox',
      fullName: 'КЛУБ • Фіналіст Турніру #1',
      email: 'nederfox@bunker.ua',
      city: 'Київ',
      platform: 'PS5',
      eaId: 'BRS_Nederfox',
      telegram: '@brs_nederfox',
      badge: 'BROTHERS_CLUB',
      elo: 1485,
      pts: 280,
      w: 7,
      d: 0,
      l: 1,
      gf: 43,
      ga: 13,
      xg: 4.4,
      poss: 57,
      passAcc: 91,
      donatedKop: 25000,
      color: '#F5C451',
    },
    {
      id: 'usr_p2',
      nickname: 'Grizzy',
      fullName: 'КЛУБ • Чвертьфіналіст (A2)',
      email: 'grizzy@bunker.ua',
      city: 'Львів',
      platform: 'PS5',
      eaId: 'Grizzy_UA',
      telegram: '@grizzy_fc',
      badge: 'BROTHERS_CLUB',
      elo: 1315,
      pts: 130,
      w: 1,
      d: 1,
      l: 1,
      gf: 13,
      ga: 14,
      xg: 3.1,
      poss: 52,
      passAcc: 87,
      donatedKop: 15000,
      color: '#00F59B',
    },
    {
      id: 'usr_p3',
      nickname: 'farawayka',
      fullName: 'ФАНАТ • Учасник Групи A',
      email: 'farawayka@bunker.ua',
      city: 'Дніпро',
      platform: 'PS5',
      eaId: 'farawayka',
      telegram: '@farawayka',
      badge: 'PATRON_ZSU',
      elo: 1185,
      pts: 65,
      w: 1,
      d: 0,
      l: 3,
      gf: 5,
      ga: 15,
      xg: 1.6,
      poss: 46,
      passAcc: 82,
      donatedKop: 20000,
      color: '#38BDF8',
    },
    {
      id: 'usr_p4',
      nickname: 'Doktot',
      fullName: 'ФАНАТ • Учасник Групи A',
      email: 'doktot@bunker.ua',
      city: 'Харків',
      platform: 'PC',
      eaId: 'Doktot_UA',
      telegram: '@doktot',
      badge: 'NONE',
      elo: 1180,
      pts: 65,
      w: 1,
      d: 0,
      l: 3,
      gf: 4,
      ga: 14,
      xg: 1.5,
      poss: 45,
      passAcc: 81,
      donatedKop: 10000,
      color: '#A78BFA',
    },

    // ГРУПА B
    {
      id: 'usr_p5',
      nickname: 'BRS_Vestern',
      fullName: 'КЛУБ • Чвертьфіналіст (B1)',
      email: 'vestern@bunker.ua',
      city: 'Одеса',
      platform: 'PS5',
      eaId: 'BRS_Vestern',
      telegram: '@brs_vestern',
      badge: 'BROTHERS_CLUB',
      elo: 1330,
      pts: 150,
      w: 3,
      d: 0,
      l: 2,
      gf: 12,
      ga: 13,
      xg: 2.8,
      poss: 53,
      passAcc: 88,
      donatedKop: 15000,
      color: '#00F59B',
    },
    {
      id: 'usr_p6',
      nickname: 'BRS_Hallowed',
      fullName: 'КЛУБ • Група B (9 очок)',
      email: 'hallowed@bunker.ua',
      city: 'Вінниця',
      platform: 'PS5',
      eaId: 'BRS_Hallowed',
      telegram: '@brs_hallowed',
      badge: 'BROTHERS_CLUB',
      elo: 1295,
      pts: 120,
      w: 3,
      d: 0,
      l: 1,
      gf: 9,
      ga: 10,
      xg: 2.5,
      poss: 51,
      passAcc: 86,
      donatedKop: 10000,
      color: '#F5C451',
    },
    {
      id: 'usr_p7',
      nickname: 'kAAp8r',
      fullName: 'ФАНАТ • Учасник Групи B',
      email: 'kaap8r@bunker.ua',
      city: 'Полтава',
      platform: 'PS5',
      eaId: 'kAAp8r',
      telegram: '@kaap8r',
      badge: 'PATRON_ZSU',
      elo: 1240,
      pts: 95,
      w: 2,
      d: 0,
      l: 0,
      gf: 2,
      ga: 0,
      xg: 2.0,
      poss: 49,
      passAcc: 84,
      donatedKop: 18000,
      color: '#22D3EE',
    },
    {
      id: 'usr_p8',
      nickname: 'berehovy1',
      fullName: 'ФАНАТ • Учасник Групи B',
      email: 'berehovy1@bunker.ua',
      city: 'Ужгород',
      platform: 'PS5',
      eaId: 'berehovy1',
      telegram: '@berehovy1',
      badge: 'NONE',
      elo: 1135,
      pts: 40,
      w: 0,
      d: 0,
      l: 6,
      gf: 0,
      ga: 6,
      xg: 0.9,
      poss: 43,
      passAcc: 79,
      donatedKop: 5000,
      color: '#64748B',
    },

    // ГРУПА C
    {
      id: 'usr_p9',
      nickname: 'BRS_Hasfer23',
      fullName: 'КЛУБ • Півфіналіст (C2)',
      email: 'hasfer23@bunker.ua',
      city: 'Київ',
      platform: 'PS5',
      eaId: 'BRS_Hasfer23',
      telegram: '@brs_hasfer23',
      badge: 'BROTHERS_CLUB',
      elo: 1395,
      pts: 210,
      w: 3,
      d: 1,
      l: 2,
      gf: 31,
      ga: 18,
      xg: 3.9,
      poss: 54,
      passAcc: 89,
      donatedKop: 15000,
      color: '#F5C451',
    },
    {
      id: 'usr_p10',
      nickname: 'Elaizer',
      fullName: 'КЛУБ • Півфіналіст (C1)',
      email: 'elaizer@bunker.ua',
      city: 'Львів',
      platform: 'PS5',
      eaId: 'Elaizer_UA',
      telegram: '@elaizer',
      badge: 'BROTHERS_CLUB',
      elo: 1445,
      pts: 235,
      w: 5,
      d: 1,
      l: 0,
      gf: 30,
      ga: 9,
      xg: 4.1,
      poss: 56,
      passAcc: 90,
      donatedKop: 20000,
      color: '#00F59B',
    },
    {
      id: 'usr_p11',
      nickname: 'ND',
      fullName: 'ФАНАТ • Учасник Групи C',
      email: 'nd@bunker.ua',
      city: 'Тернопіль',
      platform: 'PC',
      eaId: 'ND_Player',
      telegram: '@nd_fc',
      badge: 'NONE',
      elo: 1155,
      pts: 45,
      w: 0,
      d: 0,
      l: 2,
      gf: 1,
      ga: 11,
      xg: 1.2,
      poss: 44,
      passAcc: 80,
      donatedKop: 5000,
      color: '#38BDF8',
    },
    {
      id: 'usr_p12',
      nickname: 'Grud16',
      fullName: 'ФАНАТ • Учасник Групи C',
      email: 'grud16@bunker.ua',
      city: 'Чернігів',
      platform: 'PS5',
      eaId: 'Grud16',
      telegram: '@grud16',
      badge: 'NONE',
      elo: 1145,
      pts: 45,
      w: 0,
      d: 0,
      l: 3,
      gf: 2,
      ga: 25,
      xg: 1.1,
      poss: 42,
      passAcc: 78,
      donatedKop: 5000,
      color: '#FB7185',
    },

    // ГРУПА D
    {
      id: 'usr_p13',
      nickname: 'BRS_Lunnek1',
      fullName: 'КЛУБ • Чвертьфіналіст (D1)',
      email: 'lunnek1@bunker.ua',
      city: 'Київ',
      platform: 'PS5',
      eaId: 'BRS_Lunnek1',
      telegram: '@brs_lunnek1',
      badge: 'BROTHERS_CLUB',
      elo: 1370,
      pts: 175,
      w: 4,
      d: 0,
      l: 1,
      gf: 22,
      ga: 6,
      xg: 3.6,
      poss: 55,
      passAcc: 89,
      donatedKop: 15000,
      color: '#38BDF8',
    },
    {
      id: 'usr_p14',
      nickname: 'nikolay',
      fullName: 'ФАНАТ • 2 місце Групи D',
      email: 'nikolay@bunker.ua',
      city: 'Запоріжжя',
      platform: 'PS5',
      eaId: 'nikolay_fc',
      telegram: '@nikolay_ua',
      badge: 'PATRON_ZSU',
      elo: 1255,
      pts: 105,
      w: 2,
      d: 0,
      l: 2,
      gf: 10,
      ga: 12,
      xg: 2.3,
      poss: 48,
      passAcc: 84,
      donatedKop: 16500,
      color: '#22D3EE',
    },
    {
      id: 'usr_p15',
      nickname: 'Tripik',
      fullName: 'КЛУБ • Учасник Групи D',
      email: 'tripik@bunker.ua',
      city: 'Івано-Франківськ',
      platform: 'PS5',
      eaId: 'Tripik_UA',
      telegram: '@tripik',
      badge: 'BROTHERS_CLUB',
      elo: 1225,
      pts: 80,
      w: 1,
      d: 0,
      l: 1,
      gf: 4,
      ga: 4,
      xg: 2.1,
      poss: 50,
      passAcc: 85,
      donatedKop: 10000,
      color: '#F5C451',
    },
    {
      id: 'usr_p16',
      nickname: 'Osetskyi_3',
      fullName: 'ФАНАТ • Учасник Групи D',
      email: 'osetskyi3@bunker.ua',
      city: 'Рівне',
      platform: 'PS5',
      eaId: 'Osetskyi_3',
      telegram: '@osetskyi_3',
      badge: 'NONE',
      elo: 1165,
      pts: 60,
      w: 1,
      d: 0,
      l: 5,
      gf: 7,
      ga: 22,
      xg: 1.4,
      poss: 45,
      passAcc: 80,
      donatedKop: 5000,
      color: '#C084FC',
    },

    // ГРУПА E
    {
      id: 'usr_p17',
      nickname: 'BRS_YoungChamp18',
      fullName: 'КЛУБ • Півфіналіст (E1)',
      email: 'youngchamp18@bunker.ua',
      city: 'Київ',
      platform: 'PS5',
      eaId: 'BRS_YoungChamp18',
      telegram: '@brs_youngchamp18',
      badge: 'BROTHERS_CLUB',
      elo: 1430,
      pts: 220,
      w: 2,
      d: 1,
      l: 0,
      gf: 14,
      ga: 8,
      xg: 3.8,
      poss: 55,
      passAcc: 89,
      donatedKop: 15000,
      color: '#00F59B',
    },
    {
      id: 'usr_p18',
      nickname: 'BRS_PELTIK88',
      fullName: 'КЛУБ • Чвертьфіналіст (E2)',
      email: 'peltik88@bunker.ua',
      city: 'Дніпро',
      platform: 'PS5',
      eaId: 'BRS_PELTIK88',
      telegram: '@brs_peltik88',
      badge: 'BROTHERS_CLUB',
      elo: 1275,
      pts: 125,
      w: 0,
      d: 0,
      l: 3,
      gf: 5,
      ga: 14,
      xg: 2.0,
      poss: 47,
      passAcc: 83,
      donatedKop: 10000,
      color: '#F5C451',
    },
  ];

  for (const p of realPlayers) {
    const gamesPlayed = Math.max(1, p.w + p.d + p.l);
    insertUser.run(
      p.id,
      p.nickname,
      p.fullName,
      p.email,
      playerHash,
      p.city,
      p.platform,
      p.eaId,
      p.telegram,
      'PLAYER',
      p.badge,
      p.elo,
      p.pts,
      p.w,
      p.d,
      p.l,
      p.gf,
      p.ga,
      0, // tournaments_won = 0 until Grand Final completes
      0, // qualified_annual = 0 until Grand Final completes (fixes old premature banner bug!)
      gamesPlayed,
      p.xg,
      p.poss,
      p.passAcc,
      p.donatedKop,
      1,
      p.color,
      seedTs
    );
  }

  const insertTournament = db.prepare(`
    INSERT INTO tournaments (
      id, slug, title, subtitle, cup_type, format, game_mode, club_pool, equal_95_ovr,
      prize_pool_uah, entry_fee_uah, max_players, swiss_rounds, qualifiers_count,
      playoff_series_format, final_series_format, auto_confirm_minutes, pickem_locked,
      group_size, status, season_year, month_label, start_date, rules_note,
      prize_breakdown_json, champion_user_id, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // 1) Поточний Благодійний Турнір #1 на підтримку ЗСУ (LIVE: Плей-офф)
  insertTournament.run(
    'trn_oct_2026',
    'october-cup-2026',
    'Благодійний Турнір #1 • На підтримку ЗСУ',
    'ЛЧ • 2 кола (5 груп A–E + Плей-офф) • 100% на банку Project Ukraine • Пам’ятна нагорода від воїнів ЗСУ',
    'MONTHLY',
    'GROUPS_2LEGS',
    'ULTIMATE_TEAM',
    'NONE',
    0,
    0,
    10,
    18,
    0,
    8,
    'BO1',
    'BO3',
    30,
    0,
    4,
    'PLAYOFF',
    2026,
    'Турнір #1 • LIVE',
    '2026-11-01',
    '5 груп (2 кола) • Переможці груп A1–E1 + 3 найкращі 2-гі місця за очками та рейтингом виходять у 1/4 фіналу • 100% внесків на Банку ЗСУ (Project Ukraine) • Нагорода від воїнів ЗСУ 🎖️',
    JSON.stringify(MONTHLY_DEFAULT_PRIZES),
    null,
    seedTs
  );

  // 2) Наступний Благодійний Турнір #2 — Відкрита 3D-реєстрація на 128 місць у студії (Швейцарка ЛЧ!)
  insertTournament.run(
    'trn_nov_2026',
    'november-cup-2026',
    'Благодійний Турнір #2 • Ліга Чемпіонів Swiss',
    'Швейцарська система ЛЧ (до 128 гравців + Плей-офф BO3) • Обирай свою капсулу #001–#128 у 3D-студії!',
    'MONTHLY',
    'UCL_SWISS',
    'ULTIMATE_TEAM',
    'NONE',
    0,
    0,
    10,
    128,
    7,
    16,
    'BO3',
    'BO3',
    30,
    0,
    4,
    'REGISTRATION',
    2026,
    'Набір • 3D Трибуна',
    '2026-12-05',
    'Швейцарська система ЛЧ (7 турів без вильоту) • ТОП-16 виходять у Плей-офф BO3 • Персональні 3D Кібер-Капсули #001–#128 • AI Auto-VAR верифікація фото',
    JSON.stringify(MONTHLY_DEFAULT_PRIZES),
    null,
    seedTs
  );

  // 3) Підсумковий Гранд-Фінал Сезону
  insertTournament.run(
    'trn_annual_2027',
    'ukraine-grand-final-2027',
    'Підсумковий Кубок Сезону • БУНКЕР UA',
    'Елітний фінал чемпіонів та ТОП-16 рейтингу України • Головна нагорода від воїнів ЗСУ',
    'ANNUAL',
    'UCL_SWISS',
    'ULTIMATE_TEAM',
    'NONE',
    0,
    0,
    0,
    16,
    4,
    8,
    'BO3',
    'BO5',
    30,
    0,
    4,
    'REGISTRATION',
    2026,
    'Фінал Сезону',
    '2026-12-27',
    'Підсумковий благодійний турнір сезону для чемпіонів щомісячних кубків та лідерів сезонного рейтингу БУНКЕР UA.',
    JSON.stringify(ANNUAL_DEFAULT_PRIZES),
    null,
    seedTs
  );

  const insertParticipant = db.prepare(`
    INSERT INTO participants (
      id, tournament_id, user_id, slot_number, seed_pot, assigned_club_id, group_name,
      playoff_seed_label, payment_status, registered_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const tourney1Setup: Array<{
    userId: string;
    pot: number;
    group: 'A' | 'B' | 'C' | 'D' | 'E';
    seedLabel: string | null;
  }> = [
    // Група A
    { userId: 'usr_p1', pot: 1, group: 'A', seedLabel: 'A1' },
    { userId: 'usr_p2', pot: 2, group: 'A', seedLabel: 'A2' },
    { userId: 'usr_p3', pot: 3, group: 'A', seedLabel: null },
    { userId: 'usr_p4', pot: 4, group: 'A', seedLabel: null },
    // Група B
    { userId: 'usr_p5', pot: 1, group: 'B', seedLabel: 'B1' },
    { userId: 'usr_p6', pot: 2, group: 'B', seedLabel: null },
    { userId: 'usr_p7', pot: 3, group: 'B', seedLabel: null },
    { userId: 'usr_p8', pot: 4, group: 'B', seedLabel: null },
    // Група C
    { userId: 'usr_p10', pot: 1, group: 'C', seedLabel: 'C1' },
    { userId: 'usr_p9', pot: 2, group: 'C', seedLabel: 'C2' },
    { userId: 'usr_p11', pot: 3, group: 'C', seedLabel: null },
    { userId: 'usr_p12', pot: 4, group: 'C', seedLabel: null },
    // Група D
    { userId: 'usr_p13', pot: 1, group: 'D', seedLabel: 'D1' },
    { userId: 'usr_p14', pot: 2, group: 'D', seedLabel: null },
    { userId: 'usr_p15', pot: 3, group: 'D', seedLabel: null },
    { userId: 'usr_p16', pot: 4, group: 'D', seedLabel: null },
    // Група E
    { userId: 'usr_p17', pot: 1, group: 'E', seedLabel: 'E1' },
    { userId: 'usr_p18', pot: 2, group: 'E', seedLabel: 'E2' },
  ];

  tourney1Setup.forEach((row, idx) => {
    insertParticipant.run(
      `prt_t1_${idx + 1}`,
      'trn_oct_2026',
      row.userId,
      idx + 1,
      row.pot,
      null,
      row.group,
      row.seedLabel,
      'VERIFIED_MONO',
      seedTs
    );
  });

  // Pre-seed 8 гравців у Турнір #2 на різних секторах 3D-трибуни (щоб 16 місць світились вільними для бронювання!)
  const tourney2Prebooked: Array<{ userId: string; slotNumber: number }> = [
    { userId: 'usr_p1', slotNumber: 1 },
    { userId: 'usr_p10', slotNumber: 2 },
    { userId: 'usr_p17', slotNumber: 4 },
    { userId: 'usr_p9', slotNumber: 7 },
    { userId: 'usr_p13', slotNumber: 10 },
    { userId: 'usr_p5', slotNumber: 13 },
    { userId: 'usr_p3', slotNumber: 16 },
    { userId: 'usr_p14', slotNumber: 20 },
  ];

  tourney2Prebooked.forEach((row, idx) => {
    insertParticipant.run(
      `prt_t2_${idx + 1}`,
      'trn_nov_2026',
      row.userId,
      row.slotNumber,
      null,
      null,
      null,
      null,
      'VERIFIED_MONO',
      now
    );
  });

  const insertMatch = db.prepare(`
    INSERT INTO matches (
      id, tournament_id, stage, group_name, round_number, playoff_round, match_order,
      series_format, player1_id, player2_id, score1, score2, penalties1, penalties2, winner_id,
      status, submitted_by_id, ai_verification_status, ai_confidence,
      admin_note, next_match_id, next_match_slot, loser_next_match_id, loser_next_match_slot, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertGame = db.prepare(`
    INSERT INTO match_games (
      id, match_id, game_number, p1_goals, p2_goals, p1_penalties, p2_penalties,
      winner_id, submitted_by_id, p1_xg, p2_xg, p1_shots, p2_shots,
      p1_possession, p2_possession, p1_pass_acc, p2_pass_acc, ai_confidence, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const groupFixtures: Array<{
    group: 'A' | 'B' | 'C' | 'D' | 'E';
    round: number;
    p1: string;
    p2: string;
    s1: number;
    s2: number;
    note?: string;
  }> = [
    // ГРУПА A
    { group: 'A', round: 1, p1: 'usr_p1', p2: 'usr_p2', s1: 3, s2: 1 },
    { group: 'A', round: 2, p1: 'usr_p2', p2: 'usr_p1', s1: 6, s2: 5 },
    { group: 'A', round: 1, p1: 'usr_p1', p2: 'usr_p3', s1: 6, s2: 0 },
    { group: 'A', round: 2, p1: 'usr_p3', p2: 'usr_p1', s1: 1, s2: 5 },
    { group: 'A', round: 1, p1: 'usr_p1', p2: 'usr_p4', s1: 6, s2: 0 },
    { group: 'A', round: 2, p1: 'usr_p4', p2: 'usr_p1', s1: 0, s2: 4 },
    { group: 'A', round: 1, p1: 'usr_p3', p2: 'usr_p4', s1: 3, s2: 2 },
    { group: 'A', round: 2, p1: 'usr_p4', p2: 'usr_p3', s1: 2, s2: 1 },

    // ГРУПА B
    { group: 'B', round: 1, p1: 'usr_p5', p2: 'usr_p6', s1: 7, s2: 2 },
    { group: 'B', round: 2, p1: 'usr_p6', p2: 'usr_p5', s1: 5, s2: 3 },
    {
      group: 'B',
      round: 1,
      p1: 'usr_p5',
      p2: 'usr_p8',
      s1: 1,
      s2: 0,
      note: 'Технічний результат 1:0 (вихід berehovy1)',
    },
    {
      group: 'B',
      round: 2,
      p1: 'usr_p8',
      p2: 'usr_p5',
      s1: 0,
      s2: 1,
      note: 'Технічний результат 0:1 (вихід berehovy1)',
    },
    {
      group: 'B',
      round: 1,
      p1: 'usr_p6',
      p2: 'usr_p8',
      s1: 1,
      s2: 0,
      note: 'Технічний результат 1:0 (вихід berehovy1)',
    },
    {
      group: 'B',
      round: 2,
      p1: 'usr_p8',
      p2: 'usr_p6',
      s1: 0,
      s2: 1,
      note: 'Технічний результат 0:1 (вихід berehovy1)',
    },
    {
      group: 'B',
      round: 1,
      p1: 'usr_p7',
      p2: 'usr_p8',
      s1: 1,
      s2: 0,
      note: 'Технічний результат 1:0 (вихід berehovy1)',
    },
    {
      group: 'B',
      round: 2,
      p1: 'usr_p8',
      p2: 'usr_p7',
      s1: 0,
      s2: 1,
      note: 'Технічний результат 0:1 (вихід berehovy1)',
    },

    // ГРУПА C
    { group: 'C', round: 1, p1: 'usr_p10', p2: 'usr_p9', s1: 2, s2: 2 },
    { group: 'C', round: 2, p1: 'usr_p9', p2: 'usr_p10', s1: 2, s2: 3 },
    { group: 'C', round: 1, p1: 'usr_p10', p2: 'usr_p11', s1: 5, s2: 0 },
    { group: 'C', round: 2, p1: 'usr_p11', p2: 'usr_p10', s1: 1, s2: 6 },
    { group: 'C', round: 1, p1: 'usr_p10', p2: 'usr_p12', s1: 8, s2: 1 },
    { group: 'C', round: 1, p1: 'usr_p9', p2: 'usr_p12', s1: 8, s2: 0 },
    { group: 'C', round: 2, p1: 'usr_p12', p2: 'usr_p9', s1: 1, s2: 9 },

    // ГРУПА D
    { group: 'D', round: 1, p1: 'usr_p14', p2: 'usr_p16', s1: 3, s2: 0 },
    { group: 'D', round: 2, p1: 'usr_p16', p2: 'usr_p14', s1: 2, s2: 6 },
    { group: 'D', round: 1, p1: 'usr_p13', p2: 'usr_p14', s1: 5, s2: 1 },
    { group: 'D', round: 2, p1: 'usr_p14', p2: 'usr_p13', s1: 0, s2: 5 },
    { group: 'D', round: 1, p1: 'usr_p13', p2: 'usr_p16', s1: 5, s2: 0 },
    { group: 'D', round: 2, p1: 'usr_p16', p2: 'usr_p13', s1: 0, s2: 4 },
    { group: 'D', round: 1, p1: 'usr_p15', p2: 'usr_p16', s1: 3, s2: 1 },
    { group: 'D', round: 2, p1: 'usr_p16', p2: 'usr_p15', s1: 3, s2: 1 },

    // ГРУПА E
    { group: 'E', round: 1, p1: 'usr_p17', p2: 'usr_p18', s1: 4, s2: 1 },
    { group: 'E', round: 2, p1: 'usr_p18', p2: 'usr_p17', s1: 1, s2: 4 },
  ];

  groupFixtures.forEach((m, idx) => {
    const matchId = `m_oct_grp_${idx + 1}`;
    const winner = m.s1 > m.s2 ? m.p1 : m.s2 > m.s1 ? m.p2 : null;
    insertMatch.run(
      matchId,
      'trn_oct_2026',
      'GROUP',
      m.group,
      m.round,
      null,
      idx + 1,
      'BO1',
      m.p1,
      m.p2,
      m.s1,
      m.s2,
      null,
      null,
      winner,
      'COMPLETED',
      m.p1,
      'VERIFIED',
      0.98,
      m.note ?? null,
      null,
      null,
      null,
      null,
      seedTs
    );

    const xg1 = Number((Math.max(0.4, m.s1 * 0.86 + 0.35)).toFixed(2));
    const xg2 = Number((Math.max(0.3, m.s2 * 0.84 + 0.25)).toFixed(2));
    insertGame.run(
      `mg_oct_grp_${idx + 1}_1`,
      matchId,
      1,
      m.s1,
      m.s2,
      null,
      null,
      winner,
      m.p1,
      xg1,
      xg2,
      Math.max(m.s1 + 3, 5),
      Math.max(m.s2 + 2, 4),
      m.s1 >= m.s2 ? 54 : 46,
      m.s1 >= m.s2 ? 46 : 54,
      88,
      85,
      0.98,
      seedTs
    );
  });

  // ГРАНД-ФІНАЛ (BO3): A1 BRS_Nederfox vs TBA
  insertMatch.run(
    'm_oct_final',
    'trn_oct_2026',
    'PLAYOFF',
    null,
    3,
    'FINAL',
    1,
    'BO3',
    'usr_p1',
    null,
    null,
    null,
    null,
    null,
    null,
    'SCHEDULED',
    null,
    'NONE',
    null,
    null,
    null,
    null,
    null,
    null,
    seedTs
  );

  // МАТЧ ЗА 3-ТЄ МІСЦЕ: C1 BRS_Hasfer23 vs TBA
  insertMatch.run(
    'm_oct_third',
    'trn_oct_2026',
    'PLAYOFF',
    null,
    3,
    'THIRD',
    1,
    'BO1',
    'usr_p9',
    null,
    null,
    null,
    null,
    null,
    null,
    'SCHEDULED',
    null,
    'NONE',
    null,
    null,
    null,
    null,
    null,
    null,
    seedTs
  );

  // 1/2 ФІНАЛУ 1 (Завершено): A1 BRS_Nederfox 8 : 5 C1 BRS_Hasfer23
  insertMatch.run(
    'm_oct_sf1',
    'trn_oct_2026',
    'PLAYOFF',
    null,
    2,
    'SF',
    1,
    'BO1',
    'usr_p1',
    'usr_p9',
    8,
    5,
    null,
    null,
    'usr_p1',
    'COMPLETED',
    'usr_p1',
    'VERIFIED',
    0.99,
    'Півфінал 1 завершено: BRS_Nederfox виходить у Гранд-Фінал (8:5)!',
    'm_oct_final',
    1,
    'm_oct_third',
    1,
    seedTs
  );
  insertGame.run(
    'mg_oct_sf1_1',
    'm_oct_sf1',
    1,
    8,
    5,
    null,
    null,
    'usr_p1',
    'usr_p1',
    6.4,
    4.3,
    14,
    11,
    56,
    44,
    91,
    88,
    0.99,
    seedTs
  );

  // 1/2 ФІНАЛУ 2 (LIVE / Очікується): E1 BRS_YoungChamp18 vs C2 Elaizer
  insertMatch.run(
    'm_oct_sf2',
    'trn_oct_2026',
    'PLAYOFF',
    null,
    2,
    'SF',
    2,
    'BO1',
    'usr_p17',
    'usr_p10',
    null,
    null,
    null,
    null,
    null,
    'SCHEDULED',
    null,
    'NONE',
    null,
    null,
    'm_oct_final',
    2,
    'm_oct_third',
    2,
    seedTs
  );

  // 1/4 ФІНАЛУ 1..4 (Завершено)
  const completedQfs: Array<{
    id: string;
    order: number;
    p1: string;
    p2: string;
    s1: number;
    s2: number;
    pen1: number | null;
    pen2: number | null;
    winner: string;
    nextId: string;
    nextSlot: 1 | 2;
    note: string | null;
  }> = [
    {
      id: 'm_oct_qf1',
      order: 1,
      p1: 'usr_p1',
      p2: 'usr_p5',
      s1: 6,
      s2: 0,
      pen1: null,
      pen2: null,
      winner: 'usr_p1',
      nextId: 'm_oct_sf1',
      nextSlot: 1,
      note: null,
    },
    {
      id: 'm_oct_qf2',
      order: 2,
      p1: 'usr_p9',
      p2: 'usr_p13',
      s1: 5,
      s2: 4,
      pen1: null,
      pen2: null,
      winner: 'usr_p9',
      nextId: 'm_oct_sf1',
      nextSlot: 2,
      note: null,
    },
    {
      id: 'm_oct_qf3',
      order: 3,
      p1: 'usr_p17',
      p2: 'usr_p2',
      s1: 6,
      s2: 6,
      pen1: 5,
      pen2: 4,
      winner: 'usr_p17',
      nextId: 'm_oct_sf2',
      nextSlot: 1,
      note: 'Перемога BRS_YoungChamp18 у серії пенальті (5:4) після 6:6',
    },
    {
      id: 'm_oct_qf4',
      order: 4,
      p1: 'usr_p18',
      p2: 'usr_p10',
      s1: 3,
      s2: 6,
      pen1: null,
      pen2: null,
      winner: 'usr_p10',
      nextId: 'm_oct_sf2',
      nextSlot: 2,
      note: null,
    },
  ];

  for (const qf of completedQfs) {
    insertMatch.run(
      qf.id,
      'trn_oct_2026',
      'PLAYOFF',
      null,
      1,
      'QF',
      qf.order,
      'BO1',
      qf.p1,
      qf.p2,
      qf.s1,
      qf.s2,
      qf.pen1,
      qf.pen2,
      qf.winner,
      'COMPLETED',
      qf.winner,
      'VERIFIED',
      0.99,
      qf.note,
      qf.nextId,
      qf.nextSlot,
      null,
      null,
      seedTs
    );
    insertGame.run(
      `mg_${qf.id}_1`,
      qf.id,
      1,
      qf.s1,
      qf.s2,
      qf.pen1,
      qf.pen2,
      qf.winner,
      qf.winner,
      Number((qf.s1 * 0.88 + 0.5).toFixed(2)),
      Number((qf.s2 * 0.85 + 0.4).toFixed(2)),
      qf.s1 + 5,
      qf.s2 + 4,
      53,
      47,
      89,
      87,
      0.99,
      seedTs
    );
  }

  // Жива Банка ЗСУ (Monobank Project Ukraine)
  db.prepare(`
    INSERT INTO jar_state (
      send_id, mono_jar_account_id, title, balance_kopiyky, goal_kopiyky, donors_count, sync_mode, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'jar/6aFeFX1Lk2',
    null,
    'БУНКЕР UA × Project Ukraine • Допомога воїнам ЗСУ',
    214500,
    1000000,
    18,
    'FALLBACK',
    now
  );

  const insertDonation = db.prepare(`
    INSERT INTO jar_donations (
      id, send_id, tournament_id, matched_user_id, amount_kopiyky, comment_text, donated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const seedDonations = [
    {
      id: 'don_1',
      userId: 'usr_p1',
      kop: 25000,
      comment: 'BUNKER BRS_Nederfox • Слава ЗСУ!',
      at: '2026-11-02T18:15:00.000Z',
    },
    {
      id: 'don_2',
      userId: 'usr_p10',
      kop: 20000,
      comment: 'BUNKER Elaizer • На дрони хлопцям',
      at: '2026-11-03T14:40:00.000Z',
    },
    {
      id: 'don_3',
      userId: 'usr_p3',
      kop: 20000,
      comment: 'BUNKER farawayka • За Перемогу 🇺🇦',
      at: '2026-11-04T19:05:00.000Z',
    },
    {
      id: 'don_4',
      userId: 'usr_p7',
      kop: 18000,
      comment: 'BUNKER kAAp8r • Турнір #1',
      at: '2026-11-05T20:22:00.000Z',
    },
    {
      id: 'don_5',
      userId: 'usr_p14',
      kop: 16500,
      comment: 'BUNKER nikolay • Project Ukraine',
      at: '2026-11-06T16:10:00.000Z',
    },
    {
      id: 'don_6',
      userId: 'usr_p17',
      kop: 15000,
      comment: 'BUNKER BRS_YoungChamp18',
      at: '2026-11-07T11:30:00.000Z',
    },
  ];

  for (const d of seedDonations) {
    insertDonation.run(
      d.id,
      'jar/6aFeFX1Lk2',
      'trn_oct_2026',
      d.userId,
      d.kop,
      d.comment,
      d.at
    );
  }

  // Початкові прогнози Pick'em для Турніру #1 (щоб таблиця Оракулів Арени одразу працювала)
  const insertPickem = db.prepare(`
    INSERT INTO pickem_brackets (
      id, tournament_id, user_id, picks_json, points_earned, correct_picks, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  insertPickem.run(
    'pkm_1',
    'trn_oct_2026',
    'usr_p1',
    JSON.stringify({
      m_oct_qf1: 'usr_p1',
      m_oct_qf2: 'usr_p9',
      m_oct_qf3: 'usr_p17',
      m_oct_qf4: 'usr_p10',
      m_oct_sf1: 'usr_p1',
      m_oct_sf2: 'usr_p10',
      m_oct_final: 'usr_p1',
    }),
    65,
    5,
    now
  );

  insertPickem.run(
    'pkm_2',
    'trn_oct_2026',
    'usr_p13',
    JSON.stringify({
      m_oct_qf1: 'usr_p1',
      m_oct_qf2: 'usr_p13',
      m_oct_qf3: 'usr_p17',
      m_oct_qf4: 'usr_p10',
      m_oct_sf1: 'usr_p1',
      m_oct_sf2: 'usr_p17',
      m_oct_final: 'usr_p17',
    }),
    55,
    4,
    now
  );

  insertPickem.run(
    'pkm_3',
    'trn_oct_2026',
    'usr_p3',
    JSON.stringify({
      m_oct_qf1: 'usr_p1',
      m_oct_qf2: 'usr_p9',
      m_oct_qf3: 'usr_p2',
      m_oct_qf4: 'usr_p10',
      m_oct_sf1: 'usr_p1',
      m_oct_sf2: 'usr_p10',
      m_oct_final: 'usr_p10',
    }),
    55,
    4,
    now
  );

  // Живий Ready Queue на 2 години від старту БД для півфінальної пари (щоб індикатор 🟢 світився на 3D-табло)
  const expIso = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
  const insertReady = db.prepare(`
    INSERT INTO ready_queue (user_id, tournament_id, expires_at, note, last_ping_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertReady.run(
    'usr_p17',
    'trn_oct_2026',
    expIso,
    'Готовий зіграти 1/2 фіналу на PS5!',
    now,
    now
  );
  insertReady.run(
    'usr_p10',
    'trn_oct_2026',
    expIso,
    'Біля консолі, чекаю на запрошення в EA FC',
    now,
    now
  );

  // Живі відкриті виклики 1v1 для спаринг-радару
  const exp24h = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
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
    now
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
    now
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
    now
  );
}
