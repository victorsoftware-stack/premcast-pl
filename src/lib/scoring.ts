export type OutcomeType = "EXACT" | "GOAL_DIFF" | "OUTCOME" | "MISS";

export interface ScoringConfig {
  exactScorePoints: number;
  goalDiffPoints: number;
  outcomePoints: number;
  derbyBonusPoints: number;
  bankerMultiplier: number;
}

export const DEFAULT_SCORING_CONFIG: ScoringConfig = {
  exactScorePoints: 5,
  goalDiffPoints: 3,
  outcomePoints: 2,
  derbyBonusPoints: 2,
  bankerMultiplier: 2,
};

export interface ScoreCalculationResult {
  points: number;
  basePoints: number;
  derbyBonusApplied: number;
  multiplierApplied: number;
  outcomeType: OutcomeType;
}

export function getMatchResultSign(home: number, away: number): -1 | 0 | 1 {
  if (home > away) return 1;
  if (home < away) return -1;
  return 0;
}

export function calculatePredictionPoints(
  predictedHome: number,
  predictedAway: number,
  actualHome: number,
  actualAway: number,
  options: {
    isDerby?: boolean;
    isBanker?: boolean;
    config?: ScoringConfig;
  } = {}
): ScoreCalculationResult {
  const cfg = options.config ?? DEFAULT_SCORING_CONFIG;
  const isDerby = options.isDerby ?? false;
  const isBanker = options.isBanker ?? false;

  const predSign = getMatchResultSign(predictedHome, predictedAway);
  const actualSign = getMatchResultSign(actualHome, actualAway);
  const predDiff = predictedHome - predictedAway;
  const actualDiff = actualHome - actualAway;

  let outcomeType: OutcomeType = "MISS";
  let basePoints = 0;

  if (predictedHome === actualHome && predictedAway === actualAway) {
    outcomeType = "EXACT";
    basePoints = cfg.exactScorePoints;
  } else if (predSign === actualSign && predDiff === actualDiff) {
    outcomeType = "GOAL_DIFF";
    basePoints = cfg.goalDiffPoints;
  } else if (predSign === actualSign) {
    outcomeType = "OUTCOME";
    basePoints = cfg.outcomePoints;
  }

  const derbyBonusApplied = outcomeType !== "MISS" && isDerby ? cfg.derbyBonusPoints : 0;
  const multiplierApplied = outcomeType !== "MISS" && isBanker ? cfg.bankerMultiplier : 1;
  const points = (basePoints + derbyBonusApplied) * multiplierApplied;

  return {
    points,
    basePoints,
    derbyBonusApplied,
    multiplierApplied,
    outcomeType,
  };
}

export function isMatchLocked(
  kickoffAt: Date | string,
  lockMinutesBeforeKickoff: number,
  now: Date = new Date()
): boolean {
  const kickoffMs = kickoffAt instanceof Date ? kickoffAt.getTime() : new Date(kickoffAt).getTime();
  const lockMs = kickoffMs - lockMinutesBeforeKickoff * 60_000;
  return now.getTime() >= lockMs;
}

export interface StandingsClubInput {
  id: number;
  slug: string;
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
}

export interface StandingsMatchInput {
  homeClubId: number;
  awayClubId: number;
  homeScore: number | null;
  awayScore: number | null;
  status: string;
  kickoffAt: Date | string;
}

export interface StandingRow {
  position: number;
  clubId: number;
  slug: string;
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  form: ("W" | "D" | "L")[];
}

export function computeStandings(
  clubsList: StandingsClubInput[],
  matchesList: StandingsMatchInput[]
): StandingRow[] {
  const map = new Map<number, StandingRow>();

  for (const club of clubsList) {
    map.set(club.id, {
      position: 0,
      clubId: club.id,
      slug: club.slug,
      name: club.name,
      shortName: club.shortName,
      primaryColor: club.primaryColor,
      secondaryColor: club.secondaryColor,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDifference: 0,
      points: 0,
      form: [],
    });
  }

  const finishedSorted = matchesList
    .filter((m) => m.status === "FINISHED" && m.homeScore !== null && m.awayScore !== null)
    .sort((a, b) => new Date(a.kickoffAt).getTime() - new Date(b.kickoffAt).getTime());

  for (const match of finishedSorted) {
    const home = map.get(match.homeClubId);
    const away = map.get(match.awayClubId);
    if (!home || !away || match.homeScore === null || match.awayScore === null) continue;

    home.played += 1;
    away.played += 1;
    home.goalsFor += match.homeScore;
    home.goalsAgainst += match.awayScore;
    away.goalsFor += match.awayScore;
    away.goalsAgainst += match.homeScore;

    if (match.homeScore > match.awayScore) {
      home.won += 1;
      home.points += 3;
      home.form.push("W");
      away.lost += 1;
      away.form.push("L");
    } else if (match.homeScore < match.awayScore) {
      away.won += 1;
      away.points += 3;
      away.form.push("W");
      home.lost += 1;
      home.form.push("L");
    } else {
      home.drawn += 1;
      home.points += 1;
      home.form.push("D");
      away.drawn += 1;
      away.points += 1;
      away.form.push("D");
    }
  }

  const rows = Array.from(map.values()).map((row) => ({
    ...row,
    goalDifference: row.goalsFor - row.goalsAgainst,
    form: row.form.slice(-5),
  }));

  rows.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.goalDifference !== a.goalDifference) return b.goalDifference - a.goalDifference;
    if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
    return a.name.localeCompare(b.name);
  });

  rows.forEach((row, idx) => {
    row.position = idx + 1;
  });

  return rows;
}

export interface AchievementBadge {
  id: string;
  labelEs: string;
  labelEn: string;
  descriptionEs: string;
  descriptionEn: string;
  unlocked: boolean;
  icon: "target" | "flame" | "crown" | "zap" | "trophy" | "shield";
}

export function computeBadges(stats: {
  exactCount: number;
  correctCount: number;
  scoredCount: number;
  bestStreak: number;
  bankerHits: number;
  derbyHits: number;
  totalPoints: number;
}): AchievementBadge[] {
  return [
    {
      id: "first-exact",
      labelEs: "Francotirador",
      labelEn: "Sniper",
      descriptionEs: "Acierta tu primer marcador exacto",
      descriptionEn: "Hit your first exact scoreline",
      unlocked: stats.exactCount >= 1,
      icon: "target",
    },
    {
      id: "streak-5",
      labelEs: "Racha Imparable",
      labelEn: "Hot Streak",
      descriptionEs: "5+ partidos consecutivos sumando puntos",
      descriptionEn: "5+ consecutive matches scoring points",
      unlocked: stats.bestStreak >= 5,
      icon: "flame",
    },
    {
      id: "banker-boss",
      labelEs: "Banker de Oro",
      labelEn: "Golden Banker",
      descriptionEs: "Acierta 2 o más comodines x2",
      descriptionEn: "Score on 2 or more Banker x2 picks",
      unlocked: stats.bankerHits >= 2,
      icon: "zap",
    },
    {
      id: "derby-king",
      labelEs: "Rey de los Derbis",
      labelEn: "Derby King",
      descriptionEs: "Suma bono en al menos 2 derbis ingleses",
      descriptionEn: "Earn bonus points in at least 2 derbies",
      unlocked: stats.derbyHits >= 2,
      icon: "crown",
    },
    {
      id: "centurion",
      labelEs: "Club de los 50+",
      labelEn: "50+ Points Club",
      descriptionEs: "Alcanza 50 puntos en la temporada",
      descriptionEn: "Reach 50 total points in the season",
      unlocked: stats.totalPoints >= 50,
      icon: "trophy",
    },
    {
      id: "beat-the-model",
      labelEs: "Táctico PL",
      labelEn: "PL Tactician",
      descriptionEs: "Supera 55% de acierto con 5+ partidos evaluados",
      descriptionEn: "Exceed 55% accuracy over 5+ scored matches",
      unlocked: stats.scoredCount >= 5 && stats.correctCount / stats.scoredCount >= 0.55,
      icon: "shield",
    },
  ];
}
