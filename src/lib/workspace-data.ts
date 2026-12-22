import { asc, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { generateMatchInsight, type MatchPredictionInsight } from "./assistant";
import { computeBadges, computeStandings, isMatchLocked, type AchievementBadge, type StandingRow } from "./scoring";
import type { AuthUser } from "./auth";

export interface ClubDTO {
  id: number;
  slug: string;
  name: string;
  shortName: string;
  stadium: string;
  primaryColor: string;
  secondaryColor: string;
  attackStrength: number;
  defenseStrength: number;
  formString: string;
}

export interface MatchPredictionDTO {
  id: number;
  predictedHome: number;
  predictedAway: number;
  isBanker: boolean;
  usedAssistant: boolean;
  assistantSuggestedHome: number | null;
  assistantSuggestedAway: number | null;
  confidence: string;
  notes: string | null;
  pointsAwarded: number;
  modelPointsAwarded: number;
  outcomeType: string | null;
  isScored: boolean;
}

export interface MatchDTO {
  id: number;
  gameweekId: number;
  gameweekNumber: number;
  homeClub: ClubDTO;
  awayClub: ClubDTO;
  kickoffAt: string;
  status: "SCHEDULED" | "LIVE" | "FINISHED" | "POSTPONED";
  homeScore: number | null;
  awayScore: number | null;
  isDerby: boolean;
  derbyName: string | null;
  postponedFromGw: number | null;
  notes: string | null;
  isLocked: boolean;
  insight: MatchPredictionInsight;
  prediction: MatchPredictionDTO | null;
}

export interface GameweekDTO {
  id: number;
  number: number;
  name: string;
  type: "REGULAR" | "BLANK" | "DOUBLE";
  isCurrent: boolean;
  deadlineAt: string | null;
}

export interface GameweekPointsRow {
  gwNumber: number;
  gwName: string;
  userPoints: number;
  modelPoints: number;
  scoredMatches: number;
  exactHits: number;
}

export interface AuditLogDTO {
  id: number;
  matchId: number | null;
  action: string;
  newState: string | null;
  pointsDelta: number;
  createdAt: string;
}

export interface WorkspacePayload {
  user: AuthUser;
  season: {
    id: number;
    name: string;
    totalGameweeks: number;
    lockMinutesBeforeKickoff: number;
  };
  scoringRules: {
    exactScorePoints: number;
    goalDiffPoints: number;
    outcomePoints: number;
    derbyBonusPoints: number;
    bankerMultiplier: number;
    maxBankersPerGameweek: number;
  };
  clubs: ClubDTO[];
  gameweeks: GameweekDTO[];
  matches: MatchDTO[];
  standings: StandingRow[];
  analytics: {
    totalPoints: number;
    modelPoints: number;
    exactCount: number;
    correctCount: number;
    scoredCount: number;
    avgPerGw: number;
    bestStreak: number;
    bankerHits: number;
    derbyHits: number;
    gwBreakdown: GameweekPointsRow[];
    badges: AchievementBadge[];
  };
  seasonPrediction: {
    championClubId: number | null;
    top4ClubIds: number[];
    relegationClubIds: number[];
    goldenBootPlayer: string;
  };
  auditLogs: AuditLogDTO[];
}

export async function loadWorkspaceData(user: AuthUser): Promise<WorkspacePayload> {
  const db = getDb();

  const [season] = await db
    .select()
    .from(schema.seasons)
    .where(eq(schema.seasons.isActive, true))
    .limit(1);

  if (!season) {
    throw new Error("No active season configured. Run seed script.");
  }

  const [rulesRow] = await db
    .select()
    .from(schema.scoringRules)
    .where(eq(schema.scoringRules.seasonId, season.id))
    .limit(1);

  const clubsList = await db.select().from(schema.clubs).orderBy(asc(schema.clubs.name));
  const clubById = new Map<number, ClubDTO>();
  for (const c of clubsList) {
    clubById.set(c.id, c);
  }

  const gws = await db
    .select()
    .from(schema.gameweeks)
    .where(eq(schema.gameweeks.seasonId, season.id))
    .orderBy(asc(schema.gameweeks.number));
  const gwById = new Map<number, GameweekDTO>();
  const gameweeksDTO: GameweekDTO[] = gws.map((g) => {
    const dto: GameweekDTO = {
      id: g.id,
      number: g.number,
      name: g.name,
      type: g.type,
      isCurrent: g.isCurrent,
      deadlineAt: g.deadlineAt ? g.deadlineAt.toISOString() : null,
    };
    gwById.set(g.id, dto);
    return dto;
  });

  const rawMatches = await db
    .select()
    .from(schema.matches)
    .where(eq(schema.matches.seasonId, season.id))
    .orderBy(asc(schema.matches.kickoffAt));

  const userPreds = await db
    .select()
    .from(schema.predictions)
    .where(eq(schema.predictions.userId, user.id));
  const predByMatch = new Map<number, MatchPredictionDTO>();
  for (const p of userPreds) {
    predByMatch.set(p.matchId, {
      id: p.id,
      predictedHome: p.predictedHome,
      predictedAway: p.predictedAway,
      isBanker: p.isBanker,
      usedAssistant: p.usedAssistant,
      assistantSuggestedHome: p.assistantSuggestedHome,
      assistantSuggestedAway: p.assistantSuggestedAway,
      confidence: p.confidence,
      notes: p.notes,
      pointsAwarded: p.pointsAwarded,
      modelPointsAwarded: p.modelPointsAwarded,
      outcomeType: p.outcomeType,
      isScored: p.isScored,
    });
  }

  const now = new Date();
  const matchesDTO: MatchDTO[] = [];

  for (const m of rawMatches) {
    const home = clubById.get(m.homeClubId);
    const away = clubById.get(m.awayClubId);
    const gw = gwById.get(m.gameweekId);
    if (!home || !away || !gw) continue;

    const locked =
      m.status === "FINISHED" ||
      m.status === "LIVE" ||
      (m.status === "SCHEDULED" && isMatchLocked(m.kickoffAt, season.lockMinutesBeforeKickoff, now));

    matchesDTO.push({
      id: m.id,
      gameweekId: m.gameweekId,
      gameweekNumber: gw.number,
      homeClub: home,
      awayClub: away,
      kickoffAt: m.kickoffAt.toISOString(),
      status: m.status,
      homeScore: m.homeScore,
      awayScore: m.awayScore,
      isDerby: m.isDerby,
      derbyName: m.derbyName,
      postponedFromGw: m.postponedFromGw,
      notes: m.notes,
      isLocked: locked,
      insight: generateMatchInsight(home, away, { isDerby: m.isDerby }),
      prediction: predByMatch.get(m.id) ?? null,
    });
  }

  const standings = computeStandings(
    clubsList,
    rawMatches.map((m) => ({
      homeClubId: m.homeClubId,
      awayClubId: m.awayClubId,
      homeScore: m.homeScore,
      awayScore: m.awayScore,
      status: m.status,
      kickoffAt: m.kickoffAt,
    }))
  );

  // Analytics computation
  let totalPoints = 0;
  let modelPoints = 0;
  let exactCount = 0;
  let correctCount = 0;
  let scoredCount = 0;
  let currentStreak = 0;
  let bestStreak = 0;
  let bankerHits = 0;
  let derbyHits = 0;

  const gwStatsMap = new Map<number, GameweekPointsRow>();
  for (const gw of gameweeksDTO) {
    gwStatsMap.set(gw.number, {
      gwNumber: gw.number,
      gwName: `GW${gw.number}`,
      userPoints: 0,
      modelPoints: 0,
      scoredMatches: 0,
      exactHits: 0,
    });
  }

  for (const m of matchesDTO) {
    if (m.status === "FINISHED" && m.prediction?.isScored) {
      scoredCount += 1;
      totalPoints += m.prediction.pointsAwarded;
      modelPoints += m.prediction.modelPointsAwarded;

      const row = gwStatsMap.get(m.gameweekNumber);
      if (row) {
        row.userPoints += m.prediction.pointsAwarded;
        row.modelPoints += m.prediction.modelPointsAwarded;
        row.scoredMatches += 1;
        if (m.prediction.outcomeType === "EXACT") row.exactHits += 1;
      }

      if (m.prediction.outcomeType === "EXACT") {
        exactCount += 1;
      }
      if (m.prediction.outcomeType && m.prediction.outcomeType !== "MISS") {
        correctCount += 1;
        currentStreak += 1;
        if (currentStreak > bestStreak) bestStreak = currentStreak;
        if (m.prediction.isBanker) bankerHits += 1;
        if (m.isDerby) derbyHits += 1;
      } else {
        currentStreak = 0;
      }
    }
  }

  const gwBreakdown = Array.from(gwStatsMap.values()).filter((g) => g.scoredMatches > 0);
  const avgPerGw = gwBreakdown.length > 0 ? Number((totalPoints / gwBreakdown.length).toFixed(1)) : 0;

  const badges = computeBadges({
    exactCount,
    correctCount,
    scoredCount,
    bestStreak,
    bankerHits,
    derbyHits,
    totalPoints,
  });

  const [seasonPredRow] = await db
    .select()
    .from(schema.seasonPredictions)
    .where(eq(schema.seasonPredictions.seasonId, season.id))
    .limit(1);

  const safeParseIds = (raw: string | null | undefined): number[] => {
    if (!raw) return [];
    try {
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr.filter((x): x is number => typeof x === "number") : [];
    } catch {
      return [];
    }
  };

  const logs = await db
    .select()
    .from(schema.scoreAuditLogs)
    .orderBy(desc(schema.scoreAuditLogs.createdAt))
    .limit(40);

  return {
    user,
    season: {
      id: season.id,
      name: season.name,
      totalGameweeks: season.totalGameweeks,
      lockMinutesBeforeKickoff: season.lockMinutesBeforeKickoff,
    },
    scoringRules: rulesRow
      ? {
          exactScorePoints: rulesRow.exactScorePoints,
          goalDiffPoints: rulesRow.goalDiffPoints,
          outcomePoints: rulesRow.outcomePoints,
          derbyBonusPoints: rulesRow.derbyBonusPoints,
          bankerMultiplier: rulesRow.bankerMultiplier,
          maxBankersPerGameweek: rulesRow.maxBankersPerGameweek,
        }
      : {
          exactScorePoints: 5,
          goalDiffPoints: 3,
          outcomePoints: 2,
          derbyBonusPoints: 2,
          bankerMultiplier: 2,
          maxBankersPerGameweek: 1,
        },
    clubs: clubsList,
    gameweeks: gameweeksDTO,
    matches: matchesDTO,
    standings,
    analytics: {
      totalPoints,
      modelPoints,
      exactCount,
      correctCount,
      scoredCount,
      avgPerGw,
      bestStreak,
      bankerHits,
      derbyHits,
      gwBreakdown,
      badges,
    },
    seasonPrediction: {
      championClubId: seasonPredRow?.championClubId ?? null,
      top4ClubIds: safeParseIds(seasonPredRow?.top4ClubIds),
      relegationClubIds: safeParseIds(seasonPredRow?.relegationClubIds),
      goldenBootPlayer: seasonPredRow?.goldenBootPlayer ?? "",
    },
    auditLogs: logs.map((l) => ({
      id: l.id,
      matchId: l.matchId,
      action: l.action,
      newState: l.newState,
      pointsDelta: l.pointsDelta,
      createdAt: l.createdAt.toISOString(),
    })),
  };
}
