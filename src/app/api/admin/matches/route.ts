import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { matchResultSchema, sanitizeText } from "@/lib/validation";
import { recalculateMatchScores } from "@/lib/recalculate";

export async function PATCH(req: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const parsed = matchResultSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid match update payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { matchId, status, homeScore, awayScore, kickoffAt, gameweekId, isDerby, derbyName, notes } =
      parsed.data;

    if (status === "FINISHED" && (homeScore === null || homeScore === undefined || awayScore === null || awayScore === undefined)) {
      return NextResponse.json(
        { error: "Finished matches require both homeScore and awayScore." },
        { status: 400 }
      );
    }

    const db = getDb();
    const [existing] = await db
      .select()
      .from(schema.matches)
      .where(eq(schema.matches.id, matchId))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: "Match not found" }, { status: 404 });
    }

    const wasFinished = existing.status === "FINISHED";
    const updates: Partial<typeof schema.matches.$inferInsert> = {
      status,
      homeScore: status === "SCHEDULED" || status === "POSTPONED" ? null : (homeScore ?? null),
      awayScore: status === "SCHEDULED" || status === "POSTPONED" ? null : (awayScore ?? null),
      updatedAt: new Date(),
    };

    if (kickoffAt) updates.kickoffAt = new Date(kickoffAt);
    if (gameweekId) updates.gameweekId = gameweekId;
    if (isDerby !== undefined) updates.isDerby = isDerby;
    if (derbyName !== undefined) updates.derbyName = derbyName ? sanitizeText(derbyName) : null;
    if (notes !== undefined) updates.notes = notes ? sanitizeText(notes) : null;

    const [updatedMatch] = await db
      .update(schema.matches)
      .set(updates)
      .where(eq(schema.matches.id, matchId))
      .returning();

    const action = wasFinished ? "RESULT_CORRECTED" : "RESULT_SET";
    const recalc = await recalculateMatchScores(matchId, user.id, action);

    return NextResponse.json({ match: updatedMatch, recalculation: recalc });
  } catch (err) {
    console.error("Admin match update error:", err);
    return NextResponse.json({ error: "Failed to update match." }, { status: 500 });
  }
}
