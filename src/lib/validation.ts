import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(6).max(128),
});

export const goalScoreSchema = z
  .number({ invalid_type_error: "Goals must be a number" })
  .int("Goals must be an integer")
  .min(0, "Goals cannot be negative")
  .max(20, "Goals must be between 0 and 20");

export const predictionSchema = z.object({
  matchId: z.number().int().positive(),
  predictedHome: goalScoreSchema,
  predictedAway: goalScoreSchema,
  isBanker: z.boolean().optional().default(false),
  usedAssistant: z.boolean().optional().default(false),
  confidence: z.enum(["LOW", "MEDIUM", "HIGH"]).optional().default("MEDIUM"),
  notes: z.string().trim().max(280).optional().nullable(),
});

export const matchResultSchema = z.object({
  matchId: z.number().int().positive(),
  status: z.enum(["SCHEDULED", "LIVE", "FINISHED", "POSTPONED"]),
  homeScore: goalScoreSchema.nullable().optional(),
  awayScore: goalScoreSchema.nullable().optional(),
  kickoffAt: z.string().datetime().optional(),
  gameweekId: z.number().int().positive().optional(),
  isDerby: z.boolean().optional(),
  derbyName: z.string().trim().max(80).nullable().optional(),
  notes: z.string().trim().max(300).nullable().optional(),
});

export const scoringRulesSchema = z.object({
  exactScorePoints: z.number().int().min(1).max(20),
  goalDiffPoints: z.number().int().min(0).max(15),
  outcomePoints: z.number().int().min(0).max(10),
  derbyBonusPoints: z.number().int().min(0).max(10),
  bankerMultiplier: z.number().int().min(1).max(5),
  maxBankersPerGameweek: z.number().int().min(0).max(5),
});

export const seasonPredictionSchema = z.object({
  seasonId: z.number().int().positive(),
  championClubId: z.number().int().positive().nullable().optional(),
  top4ClubIds: z.array(z.number().int().positive()).max(4).optional(),
  relegationClubIds: z.array(z.number().int().positive()).max(3).optional(),
  goldenBootPlayer: z.string().trim().max(100).nullable().optional(),
});

export const preferencesSchema = z.object({
  preferredLocale: z.enum(["es", "en"]).optional(),
  preferredTheme: z.enum(["dark", "light"]).optional(),
});

export function sanitizeText(value: string): string {
  return value.replace(/[<>]/g, "").trim();
}
