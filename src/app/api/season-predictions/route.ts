import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { sanitizeText, seasonPredictionSchema } from "@/lib/validation";

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = seasonPredictionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid season prediction payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const db = getDb();
    const [existing] = await db
      .select()
      .from(schema.seasonPredictions)
      .where(
        and(
          eq(schema.seasonPredictions.userId, user.id),
          eq(schema.seasonPredictions.seasonId, parsed.data.seasonId)
        )
      )
      .limit(1);

    const payload = {
      championClubId: parsed.data.championClubId ?? null,
      top4ClubIds: JSON.stringify(parsed.data.top4ClubIds ?? []),
      relegationClubIds: JSON.stringify(parsed.data.relegationClubIds ?? []),
      goldenBootPlayer: parsed.data.goldenBootPlayer
        ? sanitizeText(parsed.data.goldenBootPlayer)
        : null,
      updatedAt: new Date(),
    };

    if (existing) {
      const [updated] = await db
        .update(schema.seasonPredictions)
        .set(payload)
        .where(eq(schema.seasonPredictions.id, existing.id))
        .returning();
      return NextResponse.json({ seasonPrediction: updated });
    }

    const [inserted] = await db
      .insert(schema.seasonPredictions)
      .values({
        userId: user.id,
        seasonId: parsed.data.seasonId,
        ...payload,
      })
      .returning();

    return NextResponse.json({ seasonPrediction: inserted });
  } catch (err) {
    console.error("Season predictions save error:", err);
    return NextResponse.json({ error: "Failed to save season predictions." }, { status: 500 });
  }
}
