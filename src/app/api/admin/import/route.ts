import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { matchResultSchema } from "@/lib/validation";
import { recalculateMatchScores } from "@/lib/recalculate";

const importSchema = z.object({
  results: z.array(matchResultSchema).min(1).max(100),
});

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const parsed = importSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid JSON import format", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const db = getDb();
    let updated = 0;

    for (const item of parsed.data.results) {
      const [existing] = await db
        .select({ id: schema.matches.id })
        .from(schema.matches)
        .where(eq(schema.matches.id, item.matchId))
        .limit(1);

      if (!existing) continue;

      await db
        .update(schema.matches)
        .set({
          status: item.status,
          homeScore: item.homeScore ?? null,
          awayScore: item.awayScore ?? null,
          updatedAt: new Date(),
        })
        .where(eq(schema.matches.id, item.matchId));

      await recalculateMatchScores(item.matchId, user.id, "RESULT_SET");
      updated += 1;
    }

    await db.insert(schema.scoreAuditLogs).values({
      matchId: null,
      actorUserId: user.id,
      action: "IMPORT",
      previousState: null,
      newState: JSON.stringify({ importedCount: updated }),
      pointsDelta: 0,
    });

    return NextResponse.json({ ok: true, updated });
  } catch (err) {
    console.error("Bulk import error:", err);
    return NextResponse.json({ error: "Import failed." }, { status: 500 });
  }
}
