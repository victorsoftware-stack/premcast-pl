import { describe, it, expect } from "vitest";
import {
  calculatePredictionPoints,
  computeBadges,
  computeStandings,
  isMatchLocked,
} from "@/lib/scoring";
import { generateMatchInsight, poissonPmf, formFactor } from "@/lib/assistant";
import { predictionSchema, loginSchema, sanitizeText } from "@/lib/validation";

describe("Scoring Engine (deterministic & idempotent)", () => {
  it("awards 5 pts for exact scoreline", () => {
    const res = calculatePredictionPoints(2, 1, 2, 1);
    expect(res.outcomeType).toBe("EXACT");
    expect(res.points).toBe(5);
  });

  it("awards 3 pts for correct outcome and goal difference", () => {
    const res = calculatePredictionPoints(3, 1, 2, 0);
    expect(res.outcomeType).toBe("GOAL_DIFF");
    expect(res.points).toBe(3);
  });

  it("awards 2 pts for 1X2 outcome only", () => {
    const res = calculatePredictionPoints(2, 1, 4, 0);
    expect(res.outcomeType).toBe("OUTCOME");
    expect(res.points).toBe(2);
  });

  it("awards 0 pts on miss even with derby bonus and banker", () => {
    const res = calculatePredictionPoints(2, 0, 0, 1, { isDerby: true, isBanker: true });
    expect(res.outcomeType).toBe("MISS");
    expect(res.points).toBe(0);
  });

  it("applies derby bonus and Banker x2 multiplier correctly", () => {
    const res = calculatePredictionPoints(3, 1, 3, 1, { isDerby: true, isBanker: true });
    // (5 exact + 2 derby) * 2 banker = 14
    expect(res.points).toBe(14);
    expect(res.derbyBonusApplied).toBe(2);
    expect(res.multiplierApplied).toBe(2);
  });

  it("locks match strictly using server UTC clock before kickoff", () => {
    const kickoff = new Date("2026-12-26T15:00:00Z");
    expect(isMatchLocked(kickoff, 5, new Date("2026-12-26T14:54:59Z"))).toBe(false);
    expect(isMatchLocked(kickoff, 5, new Date("2026-12-26T14:55:00Z"))).toBe(true);
    expect(isMatchLocked(kickoff, 5, new Date("2026-12-26T15:01:00Z"))).toBe(true);
  });

  it("computes Premier League standings with tie-breakers and last-5 form", () => {
    const clubs = [
      { id: 1, slug: "ars", name: "Arsenal", shortName: "ARS", primaryColor: "#f00", secondaryColor: "#fff" },
      { id: 2, slug: "liv", name: "Liverpool", shortName: "LIV", primaryColor: "#c00", secondaryColor: "#fff" },
    ];
    const matches = [
      { homeClubId: 1, awayClubId: 2, homeScore: 1, awayScore: 3, status: "FINISHED", kickoffAt: "2026-12-01T15:00:00Z" },
      { homeClubId: 2, awayClubId: 1, homeScore: 2, awayScore: 2, status: "FINISHED", kickoffAt: "2026-12-10T15:00:00Z" },
    ];
    const table = computeStandings(clubs, matches);
    expect(table[0]?.shortName).toBe("LIV");
    expect(table[0]?.points).toBe(4);
    expect(table[0]?.goalDifference).toBe(2);
    expect(table[0]?.form).toEqual(["W", "D"]);
    expect(table[1]?.points).toBe(1);
    expect(table[1]?.form).toEqual(["L", "D"]);
  });

  it("unlocks personal achievement badges accurately", () => {
    const badges = computeBadges({
      exactCount: 3,
      correctCount: 8,
      scoredCount: 10,
      bestStreak: 6,
      bankerHits: 2,
      derbyHits: 2,
      totalPoints: 52,
    });
    expect(badges.every((b) => b.unlocked)).toBe(true);
  });
});

describe("Poisson Statistical Assistant", () => {
  it("computes valid Poisson PMF values", () => {
    const p0 = poissonPmf(1.5, 0);
    expect(p0).toBeCloseTo(Math.exp(-1.5), 5);
  });

  it("adjusts form factor cleanly within bounds", () => {
    expect(formFactor("WWWWW")).toBeCloseTo(1.12, 2);
    expect(formFactor("LLLLL")).toBeCloseTo(0.88, 2);
  });

  it("produces normalized 1X2 probabilities summing to 100%", () => {
    const insight = generateMatchInsight(
      { attackStrength: 1.45, defenseStrength: 0.72, formString: "WWWWW" },
      { attackStrength: 0.78, defenseStrength: 1.28, formString: "LLLLD" }
    );
    expect(insight.homeWinProb + insight.drawProb + insight.awayWinProb).toBe(100);
    expect(insight.homeWinProb).toBeGreaterThan(60);
    expect(insight.topScores.length).toBe(3);
    expect(insight.bankerRecommended).toBe(true);
  });
});

describe("OWASP Input Validation & Sanitization", () => {
  it("rejects negative, decimal, and out-of-range goals", () => {
    expect(predictionSchema.safeParse({ matchId: 1, predictedHome: -1, predictedAway: 0 }).success).toBe(false);
    expect(predictionSchema.safeParse({ matchId: 1, predictedHome: 1.5, predictedAway: 0 }).success).toBe(false);
    expect(predictionSchema.safeParse({ matchId: 1, predictedHome: 25, predictedAway: 0 }).success).toBe(false);
    expect(predictionSchema.safeParse({ matchId: 1, predictedHome: 2, predictedAway: 1, isBanker: true }).success).toBe(true);
  });

  it("rejects malformed login payloads", () => {
    expect(loginSchema.safeParse({ email: "not-an-email", password: "123" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "admin@premcast.local", password: "SecurePassword1!" }).success).toBe(true);
  });

  it("strips HTML angle brackets from user notes", () => {
    expect(sanitizeText("<script>alert(1)</script>Derby pick")).toBe("scriptalert(1)/scriptDerby pick");
  });
});
