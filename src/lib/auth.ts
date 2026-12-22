import crypto from "crypto";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { eq, and, gt } from "drizzle-orm";
import { getDb, schema } from "@/db";

export const SESSION_COOKIE_NAME = "premcast_session";
const SESSION_TTL_HOURS = 24 * 14; // 14 days

export interface AuthUser {
  id: number;
  email: string;
  displayName: string;
  role: "ADMIN";
  preferredLocale: "es" | "en";
  preferredTheme: "dark" | "light";
}

function hashToken(rawToken: string): string {
  const secret = process.env.SESSION_SECRET || "dev-only-change-in-production";
  return crypto.createHmac("sha256", secret).update(rawToken).digest("hex");
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 12);
}

export async function verifyPassword(plain: string, passwordHash: string): Promise<boolean> {
  return bcrypt.compare(plain, passwordHash);
}

export async function createSession(userId: number): Promise<string> {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_HOURS * 60 * 60 * 1000);

  const db = getDb();
  await db.insert(schema.sessions).values({
    userId,
    tokenHash,
    expiresAt,
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });

  return rawToken;
}

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (rawToken) {
    try {
      const db = getDb();
      await db.delete(schema.sessions).where(eq(schema.sessions.tokenHash, hashToken(rawToken)));
    } catch {
      // Ignore cleanup errors during logout
    }
  }

  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function getSessionUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken || rawToken.length < 32) return null;

  const tokenHash = hashToken(rawToken);
  const db = getDb();

  const rows = await db
    .select({
      id: schema.users.id,
      email: schema.users.email,
      displayName: schema.users.displayName,
      role: schema.users.role,
      preferredLocale: schema.users.preferredLocale,
      preferredTheme: schema.users.preferredTheme,
    })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.sessions.userId, schema.users.id))
    .where(and(eq(schema.sessions.tokenHash, tokenHash), gt(schema.sessions.expiresAt, new Date())))
    .limit(1);

  const user = rows[0];
  if (!user || user.role !== "ADMIN") return null;

  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: "ADMIN",
    preferredLocale: user.preferredLocale === "en" ? "en" : "es",
    preferredTheme: user.preferredTheme === "light" ? "light" : "dark",
  };
}

// Simple sliding-window in-memory rate limiter for serverless protection
const rateLimitStore = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; remaining: number } {
  const now = Date.now();
  const current = rateLimitStore.get(key);

  if (!current || now >= current.resetAt) {
    rateLimitStore.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: maxRequests - 1 };
  }

  if (current.count >= maxRequests) {
    return { allowed: false, remaining: 0 };
  }

  current.count += 1;
  rateLimitStore.set(key, current);
  return { allowed: true, remaining: maxRequests - current.count };
}
