import { Pool, types } from "pg";

// All timestamps are stored/compared in UTC: the session runs in UTC and TIMESTAMP values
// (no tz) are parsed back as UTC instants, so results are identical on any server/browser time zone.
types.setTypeParser(1114, (v) => new Date(v.replace(" ", "T") + "Z"));

// Connection string comes from the environment (never hard-coded).
const globalForPg = globalThis as unknown as { pgPool?: Pool };
export const pool =
  globalForPg.pgPool ?? new Pool({ connectionString: process.env.DATABASE_URL, max: 10, options: "-c timezone=UTC" });
if (process.env.NODE_ENV !== "production") globalForPg.pgPool = pool;

/** Run fn inside a transaction; commits on success, rolls back on any error. */
export async function withTx<T>(fn: (c: import("pg").PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const out = await fn(c);
    await c.query("COMMIT");
    return out;
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
