import type {
  CupType,
  TournamentFormat,
  TournamentStatus,
  UserBadge,
} from './types';

export const BUNKER_MEDIA = {
  heroVideo: '/media/bunker-duel-reel.mp4',
  heroPoster: '/media/bunker-1v1-duel-stage.jpg',
  heroDuelAlt: '/media/bunker-hero-duel.jpg',
  podPov: '/media/bunker-pod-pov.jpg',
  screenFcMatch: '/media/screen-fc-match.jpg',
  screenFcLobby: '/media/screen-fc-lobby.jpg',
  studioBackdrop: '/media/bunker-studio-backdrop.jpg',
  zsuTrophy: '/media/bunker-zsu-trophy.jpg',
  zsuCharity: '/media/bunker-zsu-charity.jpg',
  cupPlayoff: '/media/bunker-cup-1.jpg',
  cupSwiss: '/media/bunker-swiss-cup-banner.jpg',
  cupSwissHolos: '/media/bunker-cup-2.jpg',
  autoVar: '/media/bunker-autovar.jpg',
  autoVarConsole: '/media/bunker-ai-var-hud.jpg',
  crestPng: '/images/bunker-fc-crest.png',
  vaultShield: '/images/bunker-logo-3d.jpg',
  trophyGoldPng: '/images/trophy-gold-alpha.png',
  trophyEmeraldPng: '/images/trophy-emerald-alpha.png',
  avatarGold: '/media/avatar-gold.jpg',
  avatarEmerald: '/media/avatar-emerald.jpg',
  avatarCyber: '/media/avatar-cyber.jpg',
  pro1: '/images/pro-player-1.jpg',
  pro2: '/images/pro-player-2.jpg',
  pro3: '/images/pro-player-3.jpg',
} as const;

export function getPlayerPortraitUrl(input: {
  id?: string;
  nickname?: string;
  avatarUrl?: string | null;
  badge?: UserBadge | null;
  eloRating?: number;
}): string {
  if (
    input.avatarUrl &&
    input.avatarUrl.trim() !== '' &&
    input.avatarUrl.trim() !== 'monogram'
  ) {
    return input.avatarUrl;
  }

  const key = (input.nickname || input.id || 'player').toLowerCase();

  // Гарантуємо унікальні портрети для провідних гравців Подіуму / Топ-8 (без дублів!)
  const signaturePortraits: Record<string, string> = {
    brs_nederfox: BUNKER_MEDIA.avatarGold,
    elaizer: BUNKER_MEDIA.avatarEmerald,
    brs_youngchamp18: BUNKER_MEDIA.avatarCyber,
    brs_hasfer23: BUNKER_MEDIA.pro1,
    brs_lunnek1: BUNKER_MEDIA.pro2,
    grizzy: BUNKER_MEDIA.pro3,
    nikolay: BUNKER_MEDIA.avatarEmerald,
    farawayka: BUNKER_MEDIA.pro2,
    kaap8r: BUNKER_MEDIA.avatarCyber,
    brs_peltik88: BUNKER_MEDIA.pro3,
  };
  if (signaturePortraits[key]) {
    return signaturePortraits[key];
  }

  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }

  const pool = [
    BUNKER_MEDIA.avatarGold,
    BUNKER_MEDIA.pro1,
    BUNKER_MEDIA.avatarEmerald,
    BUNKER_MEDIA.pro2,
    BUNKER_MEDIA.avatarCyber,
    BUNKER_MEDIA.pro3,
  ];

  if (input.badge === 'BROTHERS_CLUB' || (input.eloRating ?? 1200) >= 1400) {
    const elitePool = [
      BUNKER_MEDIA.avatarGold,
      BUNKER_MEDIA.pro1,
      BUNKER_MEDIA.avatarCyber,
      BUNKER_MEDIA.pro3,
    ];
    return elitePool[hash % elitePool.length];
  }
  if (input.badge === 'PATRON_ZSU') {
    const patronPool = [
      BUNKER_MEDIA.avatarEmerald,
      BUNKER_MEDIA.pro2,
      BUNKER_MEDIA.avatarGold,
    ];
    return patronPool[hash % patronPool.length];
  }
  return pool[hash % pool.length];
}

export function getTournamentKeyArt(input: {
  id?: string;
  cupType?: CupType;
  format?: TournamentFormat;
  status?: TournamentStatus;
}): string {
  if (input.cupType === 'ANNUAL') {
    return BUNKER_MEDIA.zsuTrophy;
  }
  if (input.status === 'PLAYOFF' || input.id === 'trn_oct_2026') {
    return BUNKER_MEDIA.cupPlayoff;
  }
  if (input.format === 'UCL_SWISS') {
    return BUNKER_MEDIA.cupSwiss;
  }
  return BUNKER_MEDIA.heroPoster;
}

export function getEloDivision(elo = 1200): {
  label: string;
  short: string;
  color: string;
} {
  if (elo >= 1400) {
    return { label: 'ЕЛІТА БУНКЕРА', short: 'ELITE', color: '#F5C451' };
  }
  if (elo >= 1280) {
    return { label: 'ПРО ДИВІЗІОН', short: 'PRO', color: '#00F59B' };
  }
  return { label: 'ПРЕТЕНДЕНТ', short: 'CHALLENGER', color: '#38BDF8' };
}
