import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema";

type Database = ReturnType<typeof drizzle<typeof schema>>;

const globalForDb = globalThis as unknown as {
  pgPool: Pool | undefined;
  dbInstance: Database | undefined;
};

function createPool() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured.");
  }

  const isLocal =
    connectionString.includes("localhost") || connectionString.includes("127.0.0.1");

  return new Pool({
    connectionString,
    max: process.env.NODE_ENV === "production" ? 5 : 10,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 10_000,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });
}

export function getDb(): Database {
  if (!globalForDb.dbInstance) {
    globalForDb.pgPool = createPool();
    globalForDb.dbInstance = drizzle(globalForDb.pgPool, { schema });
  }
  return globalForDb.dbInstance;
}

export async function closeDb() {
  if (globalForDb.pgPool) {
    await globalForDb.pgPool.end();
    globalForDb.pgPool = undefined;
    globalForDb.dbInstance = undefined;
  }
}

export { schema };
