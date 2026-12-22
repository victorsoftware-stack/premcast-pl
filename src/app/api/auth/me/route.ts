import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { preferencesSchema } from "@/lib/validation";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ user: null }, { status: 401 });
  }
  return NextResponse.json({ user });
}

export async function PATCH(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const parsed = preferencesSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid preferences" }, { status: 400 });
  }

  const db = getDb();
  const updates: Partial<typeof schema.users.$inferInsert> = {
    updatedAt: new Date(),
  };
  if (parsed.data.preferredLocale) updates.preferredLocale = parsed.data.preferredLocale;
  if (parsed.data.preferredTheme) updates.preferredTheme = parsed.data.preferredTheme;

  await db.update(schema.users).set(updates).where(eq(schema.users.id, user.id));
  return NextResponse.json({ ok: true, ...parsed.data });
}
