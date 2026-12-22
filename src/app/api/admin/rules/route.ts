import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { scoringRulesSchema } from "@/lib/validation";
import { recalculateSeasonScores } from "@/lib/recalculate";

export async function PATCH(req: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const parsed = scoringRulesSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid scoring rules", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const db = getDb();
    const [activeSeason] = await db
      .select()
      .from(schema.seasons)
      .where(eq(schema.seasons.isActive, true))
      .limit(1);

    if (!activeSeason) {
      return NextResponse.json({ error: "No active season found." }, { status: 404 });
    }

    const [updated] = await db
      .update(schema.scoringRules)
      .set({
        ...parsed.data,
        updatedAt: new Date(),
      })
      .where(eq(schema.scoringRules.seasonId, activeSeason.id))
      .returning();

    await db.insert(schema.scoreAuditLogs).values({
      matchId: null,
      actorUserId: user.id,
      action: "RULES_UPDATED",
      previousState: null,
      newState: JSON.stringify(parsed.data),
      pointsDelta: 0,
    });

    const recalc = await recalculateSeasonScores(activeSeason.id, user.id);

    return NextResponse.json({ rules: updated, recalculation: recalc });
  } catch (err) {
    console.error("Admin rules update error:", err);
    return NextResponse.json({ error: "Failed to update scoring rules." }, { status: 500 });
  }
}
