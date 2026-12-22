import { eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { calculatePredictionPoints, DEFAULT_SCORING_CONFIG, type ScoringConfig } from "./scoring";

export async function getSeasonScoringConfig(seasonId: number): Promise<ScoringConfig & { maxBankersPerGameweek: number }> {
  const db = getDb();
  const [rules] = await db
    .select()
    .from(schema.scoringRules)
    .where(eq(schema.scoringRules.seasonId, seasonId))
    .limit(1);

  if (!rules) {
    return { ...DEFAULT_SCORING_CONFIG, maxBankersPerGameweek: 1 };
  }

  return {
    exactScorePoints: rules.exactScorePoints,
    goalDiffPoints: rules.goalDiffPoints,
    outcomePoints: rules.outcomePoints,
    derbyBonusPoints: rules.derbyBonusPoints,
    bankerMultiplier: rules.bankerMultiplier,
    maxBankersPerGameweek: rules.maxBankersPerGameweek,
  };
}

/**
 * Atomically recalculates prediction points for a single match inside a SQL transaction.
 * Idempotent: running it multiple times produces the exact same points and never duplicates.
 */
export async function recalculateMatchScores(
  matchId: number,
  actorUserId: number | null,
  action: "RESULT_SET" | "RESULT_CORRECTED" | "RECALCULATED" = "RECALCULATED"
): Promise<{ updatedCount: number; pointsDelta: number }> {
  const db = getDb();

  return db.transaction(async (tx) => {
    const [match] = await tx
      .select()
      .from(schema.matches)
      .where(eq(schema.matches.id, matchId))
      .limit(1);

    if (!match) {
      return { updatedCount: 0, pointsDelta: 0 };
    }

    const [rulesRow] = await tx
      .select()
      .from(schema.scoringRules)
      .where(eq(schema.scoringRules.seasonId, match.seasonId))
      .limit(1);

    const config: ScoringConfig = rulesRow
      ? {
          exactScorePoints: rulesRow.exactScorePoints,
          goalDiffPoints: rulesRow.goalDiffPoints,
          outcomePoints: rulesRow.outcomePoints,
          derbyBonusPoints: rulesRow.derbyBonusPoints,
          bankerMultiplier: rulesRow.bankerMultiplier,
        }
      : DEFAULT_SCORING_CONFIG;

    const matchPredictions = await tx
      .select()
      .from(schema.predictions)
      .where(eq(schema.predictions.matchId, matchId));

    let totalDelta = 0;

    for (const pred of matchPredictions) {
      let newPoints = 0;
      let newModelPoints = 0;
      let outcomeType: string | null = null;
      let isScored = false;

      if (match.status === "FINISHED" && match.homeScore !== null && match.awayScore !== null) {
        isScored = true;
        const calc = calculatePredictionPoints(
          pred.predictedHome,
          pred.predictedAway,
          match.homeScore,
          match.awayScore,
          {
            isDerby: match.isDerby,
            isBanker: pred.isBanker,
            config,
          }
        );
        newPoints = calc.points;
        outcomeType = calc.outcomeType;

        if (pred.assistantSuggestedHome !== null && pred.assistantSuggestedAway !== null) {
          const modelCalc = calculatePredictionPoints(
            pred.assistantSuggestedHome,
            pred.assistantSuggestedAway,
            match.homeScore,
            match.awayScore,
            {
              isDerby: match.isDerby,
              isBanker: false,
              config,
            }
          );
          newModelPoints = modelCalc.points;
        }
      }

      totalDelta += newPoints - pred.pointsAwarded;

      await tx
        .update(schema.predictions)
        .set({
          pointsAwarded: newPoints,
          modelPointsAwarded: newModelPoints,
          outcomeType,
          isScored,
          updatedAt: sql`NOW()`,
        })
        .where(eq(schema.predictions.id, pred.id));
    }

    await tx.insert(schema.scoreAuditLogs).values({
      matchId: match.id,
      actorUserId,
      action,
      previousState: null,
      newState: JSON.stringify({
        status: match.status,
        homeScore: match.homeScore,
        awayScore: match.awayScore,
        updatedPredictions: matchPredictions.length,
      }),
      pointsDelta: totalDelta,
    });

    return { updatedCount: matchPredictions.length, pointsDelta: totalDelta };
  });
}

/**
 * Atomically recalculates all matches for a given season.
 */
export async function recalculateSeasonScores(
  seasonId: number,
  actorUserId: number | null
): Promise<{ matchesProcessed: number; predictionsUpdated: number; totalDelta: number }> {
  const db = getDb();
  const seasonMatches = await db
    .select({ id: schema.matches.id })
    .from(schema.matches)
    .where(eq(schema.matches.seasonId, seasonId));

  let predictionsUpdated = 0;
  let totalDelta = 0;

  for (const m of seasonMatches) {
    const res = await recalculateMatchScores(m.id, actorUserId, "RECALCULATED");
    predictionsUpdated += res.updatedCount;
    totalDelta += res.pointsDelta;
  }

  return {
    matchesProcessed: seasonMatches.length,
    predictionsUpdated,
    totalDelta,
  };
}
