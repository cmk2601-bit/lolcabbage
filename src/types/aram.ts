export type Grade = '1' | '2' | '3' | '4' | '5';

export type MatchFormat = 3 | 4 | 5;

export type TeamSide = 1 | 2;

export type SetResult = TeamSide | null;

export interface Player {
  id: string;
  uid: string;
  name: string;
  nickname: string;
  grade: Grade;
  isGuest: boolean;
  createdAt: number;
}

export interface PlayerSnapshot {
  id: string;
  name: string;
  nickname: string;
  grade: Grade;
}

export interface SideBet {
  id: string;
  requesterId: string;
  requesterTeam: TeamSide;
  acceptorIds: string[];
  selectedAcceptorIds: string[];
  acceptorTeam: TeamSide;
  cost: string;
  winnerSide: 'requester' | 'acceptor' | null;
  createdAt: number;
}

export interface SideBetSnapshot {
  id: string;
  requesterName: string;
  requesterTeam: TeamSide;
  acceptorNames: string[];
  acceptorName?: string | null;
  acceptorTeam: TeamSide;
  cost: string;
  winnerSide: 'requester' | 'acceptor' | null;
}

export interface MatchRecord {
  id: string;
  format: MatchFormat;
  mainStake?: string;
  team1Ids: string[];
  team2Ids: string[];
  team1Snapshot: PlayerSnapshot[];
  team2Snapshot: PlayerSnapshot[];
  sets: [SetResult, SetResult, SetResult];
  winner: TeamSide;
  sideBets?: SideBetSnapshot[];
  playedAt: number;
}

export interface PlayerStats {
  seriesWins: number;
  seriesLosses: number;
  totalSeries: number;
  seriesWinRate: number;
  setWins: number;
  setLosses: number;
  totalSets: number;
  setWinRate: number;
  recentForm: Array<'W' | 'L'>;
}

export interface AdminRecord {
  uid: string;
  grantedBy: string;
  createdAt: number;
}

export type RpsChoice = 'rock' | 'paper' | 'scissors';

export type DraftPickMode = 'alternating' | 'snake';

export type SharedTab = 'draft' | 'stats' | 'history';

export type SharedOverlay = '' | 'mode' | 'rps' | 'victory';

export type WaitingSort = 'recent' | 'grade' | 'winrate';

export interface DepositRecord {
  toId: string;
  paid: boolean;
}

export interface AppState {
  format: MatchFormat;
  mainStake: string;
  players: Player[];
  team1Ids: string[];
  team2Ids: string[];
  waitlistIds: string[];
  excludedIds: string[];
  team1CaptainId: string;
  team2CaptainId: string;
  draftMode: DraftPickMode;
  draftModeConfirmed: boolean;
  rpsTeam1Choice: RpsChoice | '';
  rpsTeam2Choice: RpsChoice | '';
  rpsLastTieText: string;
  rpsWinnerTeam: 0 | TeamSide;
  draftTurnIndex: number;
  draftPendingIds: string[];
  statsResetAt: number;
  playerStatsResetMap: Record<string, number>;
  currentSets: [SetResult, SetResult, SetResult];
  currentMatchRecordedId: string | null;
  matchStarted: boolean;
  depositStatus: Record<string, DepositRecord>;
  activeTab: SharedTab;
  activeOverlay: SharedOverlay;
  selectedPlayerId: string;
  waitingSort: WaitingSort;
  sideBets: SideBet[];
  matches: MatchRecord[];
}
