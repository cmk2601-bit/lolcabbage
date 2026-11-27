import {
  DraftPickMode,
  Grade,
  MatchFormat,
  MatchRecord,
  Player,
  PlayerStats,
  RpsChoice,
  SetResult,
  TeamSide,
} from '../types/aram';

export const GRADES: Grade[] = ['1', '2', '3', '4', '5'];

export interface GradeMeta {
  grade: Grade;
  score: number;
  label: string;
  badgeClass: string;
  textClass: string;
}

export const GRADE_META: Record<Grade, GradeMeta> = {
  '1': {
    grade: '1',
    score: 5,
    label: '최상',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-400/50',
    textClass: 'text-amber-300',
  },
  '2': {
    grade: '2',
    score: 4,
    label: '상',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-400/50',
    textClass: 'text-rose-300',
  },
  '3': {
    grade: '3',
    score: 3,
    label: '중',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-400/50',
    textClass: 'text-sky-300',
  },
  '4': {
    grade: '4',
    score: 2,
    label: '하',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/50',
    textClass: 'text-emerald-300',
  },
  '5': {
    grade: '5',
    score: 1,
    label: '입문',
    badgeClass: 'bg-slate-500/20 text-slate-300 border-slate-400/40',
    textClass: 'text-slate-300',
  },
};

export function normalizeGrade(raw: unknown): Grade {
  if (raw === '1' || raw === '2' || raw === '3' || raw === '4' || raw === '5') {
    return raw;
  }
  switch (raw) {
    case 'S':
      return '1';
    case 'A':
    case 'B':
      return '2';
    case 'C':
      return '3';
    case 'D':
      return '4';
    case 'E':
    case 'F':
      return '5';
    default:
      return '3';
  }
}

export function getGradeScore(grade: Grade): number {
  return GRADE_META[grade]?.score ?? 3;
}

export function getAverageGradeLabel(players: Player[]): {
  totalScore: number;
  avgScore: number;
  approxGrade: string;
} {
  if (players.length === 0) {
    return { totalScore: 0, avgScore: 0, approxGrade: '-' };
  }
  const totalScore = players.reduce((acc, p) => acc + getGradeScore(p.grade), 0);
  const avgNumericGrade =
    players.reduce((acc, p) => acc + Number(p.grade), 0) / players.length;
  return {
    totalScore,
    avgScore: totalScore / players.length,
    approxGrade: `${avgNumericGrade.toFixed(1)}등급`,
  };
}

export function formatPlayerDisplayName(name: string, nickname?: string): string {
  const cleanName = name.trim();
  const cleanNick = (nickname ?? '').trim();
  if (!cleanNick) return cleanName;
  return `${cleanName} (${cleanNick})`;
}

export function formatStakeDisplay(raw?: string): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  const cleaned = trimmed
    .replace(/\s*(Point|point|포인트|원|P)\s*$/i, '')
    .replace(/,/g, '')
    .trim();
  if (/^\d+(\.\d+)?$/.test(cleaned)) {
    return `${Number(cleaned).toLocaleString('ko-KR')} Point`;
  }
  return /point$/i.test(trimmed) ? trimmed : `${trimmed} Point`;
}

export function formatStakeShortP(raw?: string): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  const cleaned = trimmed
    .replace(/\s*(Point|point|포인트|원|P)\s*$/i, '')
    .replace(/,/g, '')
    .trim();
  if (/^\d+(\.\d+)?$/.test(cleaned)) {
    return `${Number(cleaned).toLocaleString('ko-KR')} P`;
  }
  return /p$/i.test(trimmed) ? trimmed : `${trimmed} P`;
}

export function formatSideCostPoint(raw?: string): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  const withoutUnit = trimmed
    .replace(/\s*(Point|point|포인트|만원|원|P)\s*$/i, '')
    .replace(/,/g, '')
    .trim();
  if (/^\d+(\.\d+)?$/.test(withoutUnit)) {
    const num = Number(withoutUnit);
    return `${num.toLocaleString('ko-KR')} Point`;
  }
  return /point$/i.test(trimmed) ? trimmed : `${trimmed} Point`;
}

export function parseSideCostNumber(raw?: string): number | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return null;
  const withoutUnit = trimmed
    .replace(/\s*(Point|point|포인트|만원|원|P)\s*$/i, '')
    .replace(/,/g, '')
    .trim();
  if (/^\d+(\.\d+)?$/.test(withoutUnit)) {
    const num = Number(withoutUnit);
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

export function formatTotalSideCostPoint(
  raw: string | undefined,
  count: number
): string | null {
  if (count <= 0) return null;
  const unit = parseSideCostNumber(raw);
  if (unit === null) return null;
  const total = Number((unit * count).toFixed(2));
  return `${total.toLocaleString('ko-KR')} Point`;
}

export function isSameLocalDay(ts1: number, ts2: number): boolean {
  const d1 = new Date(ts1);
  const d2 = new Date(ts2);
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  );
}

/**
 * Supports typing "홍길동 (칼바람장인)" directly in the name field
 * when nickname field is left empty, or keeping separate inputs cleanly.
 */
export function parsePlayerInput(
  rawName: string,
  rawNickname: string
): { name: string; nickname: string } {
  const trimmedName = rawName.trim();
  const trimmedNick = rawNickname.trim();
  if (trimmedNick) {
    return { name: trimmedName, nickname: trimmedNick };
  }

  const parenMatch = trimmedName.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
  if (parenMatch) {
    return {
      name: parenMatch[1].trim(),
      nickname: parenMatch[2].trim(),
    };
  }

  return { name: trimmedName, nickname: '' };
}

export function getSeriesScore(sets: [SetResult, SetResult, SetResult]): {
  team1Wins: number;
  team2Wins: number;
  seriesWinner: TeamSide | null;
} {
  let team1Wins = 0;
  let team2Wins = 0;
  for (const s of sets) {
    if (s === 1) team1Wins += 1;
    if (s === 2) team2Wins += 1;
  }
  const seriesWinner: TeamSide | null =
    team1Wins >= 2 ? 1 : team2Wins >= 2 ? 2 : null;
  return { team1Wins, team2Wins, seriesWinner };
}

export function calculatePlayerStats(
  playerId: string,
  matches: MatchRecord[],
  resetCutoffMs: number = 0
): PlayerStats {
  let seriesWins = 0;
  let seriesLosses = 0;
  let setWins = 0;
  let setLosses = 0;
  const recentForm: Array<'W' | 'L'> = [];

  for (const match of matches) {
    if (resetCutoffMs > 0 && match.playedAt <= resetCutoffMs) continue;
    const inTeam1 = match.team1Ids.includes(playerId);
    const inTeam2 = match.team2Ids.includes(playerId);
    if (!inTeam1 && !inTeam2) continue;

    const playerSide: TeamSide = inTeam1 ? 1 : 2;
    const wonSeries = match.winner === playerSide;

    if (wonSeries) {
      seriesWins += 1;
    } else {
      seriesLosses += 1;
    }

    if (recentForm.length < 5) {
      recentForm.push(wonSeries ? 'W' : 'L');
    }

    for (const setWinner of match.sets) {
      if (setWinner === null) continue;
      if (setWinner === playerSide) {
        setWins += 1;
      } else {
        setLosses += 1;
      }
    }
  }

  const totalSeries = seriesWins + seriesLosses;
  const totalSets = setWins + setLosses;

  return {
    seriesWins,
    seriesLosses,
    totalSeries,
    seriesWinRate: totalSeries > 0 ? (seriesWins / totalSeries) * 100 : 0,
    setWins,
    setLosses,
    totalSets,
    setWinRate: totalSets > 0 ? (setWins / totalSets) * 100 : 0,
    recentForm,
  };
}

export function calculateTodayPlayerStats(
  playerId: string,
  matches: MatchRecord[],
  nowTs: number = Date.now(),
  resetCutoffMs: number = 0
): PlayerStats {
  const todayMatches = matches.filter(
    (m) => m.playedAt > resetCutoffMs && isSameLocalDay(m.playedAt, nowTs)
  );
  return calculatePlayerStats(playerId, todayMatches, resetCutoffMs);
}

export interface DraftTurnStep {
  team: TeamSide;
  count: number;
}

export function buildDraftSchedule(
  format: MatchFormat,
  winnerTeam: TeamSide,
  mode: DraftPickMode
): DraftTurnStep[] {
  const loserTeam: TeamSide = winnerTeam === 1 ? 2 : 1;
  const remainingPerTeam = Math.max(0, format - 1);
  if (remainingPerTeam === 0) return [];

  if (mode === 'alternating') {
    const steps: DraftTurnStep[] = [];
    for (let i = 0; i < remainingPerTeam; i += 1) {
      steps.push({ team: winnerTeam, count: 1 });
      steps.push({ team: loserTeam, count: 1 });
    }
    return steps;
  }

  // Fair snake draft: winner picks 1, then loser picks 2, winner picks 2, ..., last team picks remainder
  let rem1 = remainingPerTeam;
  let rem2 = remainingPerTeam;
  const steps: DraftTurnStep[] = [];

  if (winnerTeam === 1) {
    steps.push({ team: 1, count: 1 });
    rem1 -= 1;
  } else {
    steps.push({ team: 2, count: 1 });
    rem2 -= 1;
  }

  let current: TeamSide = loserTeam;
  while (rem1 > 0 || rem2 > 0) {
    const rem = current === 1 ? rem1 : rem2;
    if (rem > 0) {
      const count = Math.min(2, rem);
      steps.push({ team: current, count });
      if (current === 1) rem1 -= count;
      else rem2 -= count;
    }
    current = current === 1 ? 2 : 1;
  }

  return steps;
}

export function resolveRpsWinner(c1: RpsChoice, c2: RpsChoice): 0 | TeamSide {
  if (c1 === c2) return 0;
  if (
    (c1 === 'rock' && c2 === 'scissors') ||
    (c1 === 'scissors' && c2 === 'paper') ||
    (c1 === 'paper' && c2 === 'rock')
  ) {
    return 1;
  }
  return 2;
}

export function getRpsChoiceLabel(choice: RpsChoice): string {
  switch (choice) {
    case 'scissors':
      return '가위';
    case 'rock':
      return '바위';
    case 'paper':
      return '보';
  }
}

export function getTeamAverageWinRate(
  players: Player[],
  statsMap: Map<string, PlayerStats>
): { avgWinRate: number | null; playedCount: number } {
  const played = players.filter(
    (p) => (statsMap.get(p.id)?.totalSeries ?? 0) > 0
  );
  if (played.length === 0) {
    return { avgWinRate: null, playedCount: 0 };
  }
  const sum = played.reduce(
    (acc, p) => acc + (statsMap.get(p.id)?.seriesWinRate ?? 0),
    0
  );
  return { avgWinRate: sum / played.length, playedCount: played.length };
}

export interface MatchPrediction {
  team1Prob: number;
  team2Prob: number;
  favoredTeam: 0 | TeamSide;
  verdictLabel: string;
  expectedScore: string;
  reasonText: string;
}

export function predictMatchOutcome(
  team1Players: Player[],
  team2Players: Player[],
  statsMap: Map<string, PlayerStats>
): MatchPrediction | null {
  if (team1Players.length === 0 || team2Players.length === 0) {
    return null;
  }

  const g1 = getAverageGradeLabel(team1Players);
  const g2 = getAverageGradeLabel(team2Players);
  const gradeDiff = g1.avgScore - g2.avgScore;

  // Bayesian-smoothed win rate per player (prior: 50% with weight 3 games)
  const getSmoothedTeamWinRate = (team: Player[]) => {
    let sum = 0;
    let playedCount = 0;
    for (const p of team) {
      const s = statsMap.get(p.id);
      if (s && s.totalSeries > 0) {
        playedCount += 1;
        sum += ((s.seriesWins + 1.5) / (s.totalSeries + 3)) * 100;
      } else {
        sum += 50;
      }
    }
    return {
      smoothedAvg: sum / team.length,
      playedCount,
    };
  };

  const w1 = getSmoothedTeamWinRate(team1Players);
  const w2 = getSmoothedTeamWinRate(team2Players);
  const rawWr1 = getTeamAverageWinRate(team1Players, statsMap);
  const rawWr2 = getTeamAverageWinRate(team2Players, statsMap);
  const wrDiff = w1.smoothedAvg - w2.smoothedAvg;

  const sizeDiff = team1Players.length - team2Players.length;
  const logit = gradeDiff * 0.9 + (wrDiff / 100) * 2.2 + sizeDiff * 0.65;
  const rawTeam1Pct = (1 / (1 + Math.exp(-logit))) * 100;
  const team1Prob = Math.max(10, Math.min(90, Math.round(rawTeam1Pct)));
  const team2Prob = 100 - team1Prob;

  const edge = Math.abs(team1Prob - 50);
  const favoredTeam: 0 | TeamSide =
    team1Prob >= 53 ? 1 : team2Prob >= 53 ? 2 : 0;

  let verdictLabel = '초박빙 승부 (50:50)';
  let expectedScore = '2 : 1 박빙';

  if (favoredTeam !== 0) {
    if (edge >= 16) {
      verdictLabel = `${favoredTeam}팀 강력 우세`;
      expectedScore = favoredTeam === 1 ? '1팀 2:0 예상' : '2팀 2:0 예상';
    } else if (edge >= 8) {
      verdictLabel = `${favoredTeam}팀 우세`;
      expectedScore = favoredTeam === 1 ? '1팀 2:1 예상' : '2팀 2:1 예상';
    } else {
      verdictLabel = `${favoredTeam}팀 근소 우세`;
      expectedScore = favoredTeam === 1 ? '1팀 2:1 예상' : '2팀 2:1 예상';
    }
  }

  const wrPart1 =
    rawWr1.avgWinRate !== null ? ` · 승률 ${rawWr1.avgWinRate.toFixed(0)}%` : '';
  const wrPart2 =
    rawWr2.avgWinRate !== null ? ` · 승률 ${rawWr2.avgWinRate.toFixed(0)}%` : '';
  const basisTag =
    w1.playedCount + w2.playedCount > 0 ? '등급+승률 분석' : '등급 기반 분석';

  const reasonText = `${basisTag} · 1팀 평균 ${g1.approxGrade}${wrPart1} vs 2팀 평균 ${g2.approxGrade}${wrPart2}`;

  return {
    team1Prob,
    team2Prob,
    favoredTeam,
    verdictLabel,
    expectedScore,
    reasonText,
  };
}
