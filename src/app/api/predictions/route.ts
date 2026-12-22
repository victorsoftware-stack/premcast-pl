import { NextRequest, NextResponse } from "next/server";
import { eq, and, ne } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { checkRateLimit, getSessionUser } from "@/lib/auth";
import { predictionSchema, sanitizeText } from "@/lib/validation";
import { isMatchLocked } from "@/lib/scoring";
import { generateMatchInsight } from "@/lib/assistant";
import { getSeasonScoringConfig } from "@/lib/recalculate";

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rate = checkRateLimit(`predict:${user.id}`, 60, 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  try {
    const body = await req.json();
    const parsed = predictionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid prediction values", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { matchId, predictedHome, predictedAway, isBanker, usedAssistant, confidence, notes } =
      parsed.data;

    const db = getDb();

    const [match] = await db
      .select()
      .from(schema.matches)
      .where(eq(schema.matches.id, matchId))
      .limit(1);

    if (!match) {
      return NextResponse.json({ error: "Match not found" }, { status: 404 });
    }

    const [season] = await db
      .select()
      .from(schema.seasons)
      .where(eq(schema.seasons.id, match.seasonId))
      .limit(1);

    const lockMinutes = season?.lockMinutesBeforeKickoff ?? 5;

    // Server-side UTC anti-cheat deadline check
    if (
      match.status === "FINISHED" ||
      match.status === "LIVE" ||
      (match.status === "SCHEDULED" && isMatchLocked(match.kickoffAt, lockMinutes))
    ) {
      return NextResponse.json(
        { error: "This match is locked (past UTC deadline)." },
        { status: 409 }
      );
    }

    const rules = await getSeasonScoringConfig(match.seasonId);

    // Fetch clubs for Poisson snapshot
    const [homeClub] = await db
      .select()
      .from(schema.clubs)
      .where(eq(schema.clubs.id, match.homeClubId))
      .limit(1);
    const [awayClub] = await db
      .select()
      .from(schema.clubs)
      .where(eq(schema.clubs.id, match.awayClubId))
      .limit(1);

    const insight =
      homeClub && awayClub
        ? generateMatchInsight(homeClub, awayClub, { isDerby: match.isDerby })
        : null;

    const saved = await db.transaction(async (tx) => {
      // Enforce Banker x2 limit per gameweek (atomic)
      if (isBanker && rules.maxBankersPerGameweek > 0) {
        const gwMatches = await tx
          .select({ id: schema.matches.id })
          .from(schema.matches)
          .where(eq(schema.matches.gameweekId, match.gameweekId));

        const gwMatchIds = gwMatches.map((m) => m.id);
        if (rules.maxBankersPerGameweek === 1) {
          // Automatically move Banker from any other match in the same GW
          for (const otherId of gwMatchIds) {
            if (otherId !== match.id) {
              await tx
                .update(schema.predictions)
                .set({ isBanker: false, updatedAt: new Date() })
                .where(
                  and(
                    eq(schema.predictions.userId, user.id),
                    eq(schema.predictions.matchId, otherId),
                    eq(schema.predictions.isBanker, true)
                  )
                );
            }
          }
        } else {
          const existingBankers = await tx
            .select({ matchId: schema.predictions.matchId })
            .from(schema.predictions)
            .where(
              and(
                eq(schema.predictions.userId, user.id),
                eq(schema.predictions.isBanker, true),
                ne(schema.predictions.matchId, match.id)
              )
            );
          const countInGw = existingBankers.filter((b) => gwMatchIds.includes(b.matchId)).length;
          if (countInGw >= rules.maxBankersPerGameweek) {
            throw new Error("BANKER_LIMIT_REACHED");
          }
        }
      }

      const [existing] = await tx
        .select()
        .from(schema.predictions)
        .where(
          and(
            eq(schema.predictions.userId, user.id),
            eq(schema.predictions.matchId, match.id)
          )
        )
        .limit(1);

      const safeNotes = notes ? sanitizeText(notes) : null;

      if (existing) {
        const [updated] = await tx
          .update(schema.predictions)
          .set({
            predictedHome,
            predictedAway,
            isBanker: Boolean(isBanker),
            usedAssistant: Boolean(usedAssistant),
            confidence,
            notes: safeNotes,
            assistantSuggestedHome:
              existing.assistantSuggestedHome ?? insight?.recommendedHome ?? null,
            assistantSuggestedAway:
              existing.assistantSuggestedAway ?? insight?.recommendedAway ?? null,
            updatedAt: new Date(),
          })
          .where(eq(schema.predictions.id, existing.id))
          .returning();
        return updated;
      }

      const [inserted] = await tx
        .insert(schema.predictions)
        .values({
          userId: user.id,
          matchId: match.id,
          predictedHome,
          predictedAway,
          isBanker: Boolean(isBanker),
          usedAssistant: Boolean(usedAssistant),
          confidence,
          notes: safeNotes,
          assistantSuggestedHome: insight?.recommendedHome ?? null,
          assistantSuggestedAway: insight?.recommendedAway ?? null,
        })
        .returning();

      return inserted;
    });

    return NextResponse.json({ prediction: saved });
  } catch (err) {
    if (err instanceof Error && err.message === "BANKER_LIMIT_REACHED") {
      return NextResponse.json(
        { error: "Banker x2 limit reached for this Gameweek." },
        { status: 409 }
      );
    }
    console.error("Save prediction error:", err);
    return NextResponse.json({ error: "Failed to save prediction." }, { status: 500 });
  }
}
