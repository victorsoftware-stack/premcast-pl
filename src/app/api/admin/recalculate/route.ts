import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { recalculateSeasonScores } from "@/lib/recalculate";

export async function POST() {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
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

  const result = await recalculateSeasonScores(activeSeason.id, user.id);
  return NextResponse.json({ ok: true, ...result });
}
