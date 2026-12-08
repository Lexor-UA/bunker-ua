export type PlatformType = 'PS5' | 'PC' | 'XBOX';
export type UserRole = 'PLAYER' | 'STREAMER' | 'REFEREE' | 'ADMIN' | 'OWNER';
export type UserBadge =
  | 'NONE'
  | 'BROTHERS_CLUB'
  | 'PATRON_ZSU'
  | 'VERIFIED_PRO';

export type CupType = 'MONTHLY' | 'ANNUAL' | 'SPECIAL';
export type TournamentFormat =
  | 'UCL_SWISS'
  | 'GROUPS_2LEGS'
  | 'GROUPS_1LEG'
  | 'SINGLE_ELIM'
  | 'DOUBLE_ELIM';

export type SeriesFormat = 'BO1' | 'BO2_AGG' | 'BO3' | 'BO5';
export type GameMode = 'KICKOFF_CLUB_DRAFT' | 'ULTIMATE_TEAM';
export type ClubPoolType = 'ALL_TOP' | 'BALANCED_45' | 'ELITE_5' | 'NONE';

export type TournamentStatus =
  | 'REGISTRATION'
  | 'CLUB_DRAW'
  | 'GROUP_STAGE'
  | 'PLAYOFF'
  | 'COMPLETED';

export type MatchStage = 'GROUP' | 'SWISS' | 'PLAYOFF';
export type PlayoffRound = 'PLAY_IN' | 'R16' | 'QF' | 'SF' | 'THIRD' | 'FINAL';
export type MatchStatus =
  | 'SCHEDULED'
  | 'PENDING_CONFIRM'
  | 'DISPUTED'
  | 'COMPLETED';

export type AiVerificationStatus = 'NONE' | 'VERIFIED' | 'WARNING' | 'REJECTED';

export interface Club {
  id: string;
  name: string;
  shortCode: string;
  country: string;
  league: string;
  stars: 5 | 4.5;
  tier: 'ELITE_5' | 'BALANCED_45' | 'UPL_PRIDE';
  ovr: number;
  primaryColor: string;
  secondaryColor: string;
}

export interface User {
  id: string;
  nickname: string;
  fullName: string;
  email: string;
  telegramId?: number | null;
  telegramUsername?: string;
  city: string;
  platform: PlatformType;
  eaId: string;
  telegram: string;
  role: UserRole;
  badge: UserBadge;
  eloRating: number;
  seasonPoints: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  tournamentsWon: number;
  qualifiedAnnual: boolean;
  telemetryGames: number;
  avgXg: number;
  avgPossession: number;
  avgPassAcc: number;
  totalDonatedKopiyky: number;
  onboardingDone: boolean;
  isReadyNow?: boolean;
  readyExpiresAt?: string | null;
  avatarColor: string;
  avatarUrl?: string;
  payoutCard?: string;
  createdAt: string;
}

export interface PrizeTier {
  place: string;
  amountUah: number;
  points: number;
  badge?: string;
}

export interface Tournament {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  cupType: CupType;
  format: TournamentFormat;
  gameMode: GameMode;
  clubPool: ClubPoolType;
  equal95Ovr: boolean;
  prizePoolUah: number;
  entryFeeUah: number;
  maxPlayers: number;
  swissRounds: number;
  qualifiersCount: number;
  playoffSeriesFormat: SeriesFormat;
  finalSeriesFormat: SeriesFormat;
  autoConfirmMinutes: number;
  pickemLocked: boolean;
  groupSize: number;
  status: TournamentStatus;
  seasonYear: number;
  monthLabel: string;
  startDate: string;
  rulesNote: string;
  prizeBreakdown: PrizeTier[];
  championUserId: string | null;
  participantCount?: number;
  completedMatchCount?: number;
  totalMatchCount?: number;
  championNickname?: string | null;
  createdAt: string;
}

export interface Participant {
  id: string;
  tournamentId: string;
  userId: string;
  slotNumber: number;
  seedPot: number | null;
  assignedClubId: string | null;
  groupName: string | null;
  playoffSeedLabel: string | null;
  paymentStatus: 'FREE' | 'PAID' | 'VERIFIED_MONO';
  registeredAt: string;
  // Joined user fields
  nickname: string;
  fullName: string;
  city: string;
  platform: PlatformType;
  eaId: string;
  telegram: string;
  eloRating: number;
  badge: UserBadge;
  isReadyNow: boolean;
  seasonPoints: number;
  avatarColor: string;
  avatarUrl?: string;
  club: Club | null;
}

export interface MatchPlayerInfo {
  id: string;
  nickname: string;
  city: string;
  platform: PlatformType;
  eaId: string;
  telegram: string;
  eloRating: number;
  badge: UserBadge;
  isReadyNow: boolean;
  playoffSeedLabel: string | null;
  avatarColor: string;
  club: Club | null;
}

export interface MatchGame {
  id: string;
  matchId: string;
  gameNumber: number;
  p1Goals: number;
  p2Goals: number;
  p1Penalties: number | null;
  p2Penalties: number | null;
  winnerId: string | null;
  submittedById: string | null;
  proofImageUrl: string | null;
  p1Xg: number | null;
  p2Xg: number | null;
  p1Shots: number | null;
  p2Shots: number | null;
  p1Possession: number | null;
  p2Possession: number | null;
  p1PassAcc: number | null;
  p2PassAcc: number | null;
  p1RedCards: number;
  p2RedCards: number;
  aiConfidence: number | null;
  createdAt: string;
}

export interface AiArbiterVerdict {
  recommendedAction:
    | 'CONFIRM_SCORE'
    | 'REPLAY_REMAINING_MINUTES'
    | 'FULL_REPLAY'
    | 'TECHNICAL_WIN_P1'
    | 'TECHNICAL_WIN_P2';
  replayMinutesLeft: number | null;
  carryOverScore: [number, number] | null;
  officialVerdictUk: string;
  reasoningUk: string;
  generatedAt: string;
}

export interface Match {
  id: string;
  tournamentId: string;
  stage: MatchStage;
  groupName: string | null;
  roundNumber: number;
  playoffRound: PlayoffRound | null;
  matchOrder: number;
  seriesFormat: SeriesFormat;
  player1Id: string | null;
  player2Id: string | null;
  score1: number | null;
  score2: number | null;
  penalties1: number | null;
  penalties2: number | null;
  winnerId: string | null;
  status: MatchStatus;
  submittedById: string | null;
  autoConfirmAt: string | null;
  proofImageUrl: string | null;
  aiVerificationStatus: AiVerificationStatus;
  aiConfidence: number | null;
  aiSummaryJson: string | null;
  disputeReason: string | null;
  disputeImageUrl: string | null;
  aiArbiterVerdict: AiArbiterVerdict | null;
  adminNote: string | null;
  p1CheckedInAt?: string | null;
  p2CheckedInAt?: string | null;
  nextMatchId: string | null;
  nextMatchSlot: 1 | 2 | null;
  loserNextMatchId: string | null;
  loserNextMatchSlot: 1 | 2 | null;
  streamUrl?: string | null;
  updatedAt: string;
  player1: MatchPlayerInfo | null;
  player2: MatchPlayerInfo | null;
  games?: MatchGame[];
  tournamentTitle?: string;
  tournamentSlug?: string;
}

export interface GroupStandingRow {
  userId: string;
  nickname: string;
  city: string;
  platform: PlatformType;
  eaId: string;
  eloRating: number;
  badge: UserBadge;
  isReadyNow: boolean;
  avgXg: number;
  avatarColor: string;
  seedPot: number | null;
  club: Club | null;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
  rank: number;
  qualifies: boolean;
  qualificationTier?: 'DIRECT' | 'PLAY_IN' | 'OUT';
}

export interface JarDonation {
  id: string;
  sendId: string;
  tournamentId: string | null;
  matchedUserId: string | null;
  matchedNickname?: string | null;
  amountKopiyky: number;
  amountUah: number;
  commentText: string;
  donatedAt: string;
}

export interface JarState {
  sendId: string;
  jarUrl: string;
  cardFormatted: string;
  title: string;
  balanceKopiyky: number;
  balanceUah: number;
  goalKopiyky: number;
  goalUah: number;
  progressPct: number;
  donorsCount: number;
  syncMode: 'WEBHOOK' | 'POLLING' | 'FALLBACK';
  updatedAt: string;
  recentDonations: JarDonation[];
}

export interface PickemLeaderboardRow {
  userId: string;
  nickname: string;
  badge: UserBadge;
  avatarColor: string;
  pointsEarned: number;
  correctPicks: number;
  totalPicks: number;
  updatedAt: string;
}

export interface ReadyPlayerEntry {
  userId: string;
  nickname: string;
  platform: PlatformType;
  eaId: string;
  telegram: string;
  eloRating: number;
  badge: UserBadge;
  tournamentId: string;
  expiresAt: string;
  note: string;
  inLiveMatch?: boolean;
  liveMatchLabel?: string | null;
}

export interface OpenChallenge {
  id: string;
  challengerId: string;
  challenger: {
    userId: string;
    nickname: string;
    platform: PlatformType;
    eaId: string;
    telegram: string;
    eloRating: number;
    badge: UserBadge;
    city: string;
    avatarColor: string;
  } | null;
  acceptedById: string | null;
  acceptedBy: {
    userId: string;
    nickname: string;
    platform: PlatformType;
    eaId: string;
    telegram: string;
    eloRating: number;
    badge: UserBadge;
    city: string;
    avatarColor: string;
  } | null;
  platform: PlatformType | 'ANY';
  gameMode: GameMode;
  eloMin: number;
  eloMax: number;
  note: string;
  isRanked: boolean;
  seriesFormat: 'BO1' | 'BO3';
  targetOpponentId: string | null;
  targetOpponent: {
    userId: string;
    nickname: string;
    platform: PlatformType;
    eaId: string;
    telegram: string;
    eloRating: number;
    badge: UserBadge;
    city: string;
    avatarColor: string;
  } | null;
  score1: number | null;
  score2: number | null;
  submittedById: string | null;
  winnerId: string | null;
  proofImageUrl: string | null;
  eloDelta: number | null;
  completedAt: string | null;
  status: 'OPEN' | 'ACCEPTED' | 'PENDING_CONFIRM' | 'COMPLETED' | 'CANCELLED';
  expiresAt: string;
  createdAt: string;
}

export interface MatchMessage {
  id: string;
  matchId: string;
  senderId: string;
  senderNickname: string;
  senderAvatarColor: string;
  body: string;
  isQuickPing: boolean;
  createdAt: string;
}

export interface HeadToHeadSummary {
  p1Id: string;
  p2Id: string;
  totalPlayed: number;
  p1Wins: number;
  p2Wins: number;
  draws: number;
  p1Goals: number;
  p2Goals: number;
  p1WinProbPct: number;
  p2WinProbPct: number;
}

export interface ArenaSearchResults {
  players: Array<
    Pick<
      User,
      | 'id'
      | 'nickname'
      | 'eaId'
      | 'city'
      | 'platform'
      | 'eloRating'
      | 'badge'
      | 'avatarColor'
      | 'avatarUrl'
      | 'isReadyNow'
    >
  >;
  tournaments: Array<
    Pick<
      Tournament,
      | 'id'
      | 'slug'
      | 'title'
      | 'status'
      | 'format'
      | 'monthLabel'
      | 'participantCount'
      | 'maxPlayers'
    >
  >;
}

export interface EaComplianceSummary {
  calendarYear: number;
  totalPrizeUah: number;
  totalPrizeUsd: number;
  limitUsd: number;
  limitUah: number;
  remainingUsd: number;
  remainingUah: number;
  usagePercent: number;
  exchangeRateUahPerUsd: number;
  maxEntryFeeUsd: number;
  maxEntryFeeUah: number;
  isCompliant: boolean;
  tournamentsCount: number;
}

export interface PlayerTournamentParticipation {
  participantId: string;
  tournamentId: string;
  tournamentSlug: string;
  tournamentTitle: string;
  tournamentSubtitle: string;
  cupType: CupType;
  format: TournamentFormat;
  gameMode: GameMode;
  status: TournamentStatus;
  prizePoolUah: number;
  monthLabel: string;
  startDate: string;
  slotNumber: number | null;
  seedPot: number | null;
  groupName: string | null;
  playoffSeedLabel: string | null;
  club: Club | null;
  isChampion: boolean;
  stageReachedLabel: string;
}

export interface PlayerProfileData {
  user: User;
  nationalRank: number;
  totalRankedPlayers: number;
  participations: PlayerTournamentParticipation[];
  matches: Match[];
}
