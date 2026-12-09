import { Client } from "pg";

/**
 * Gives a test file its own empty PostgreSQL database and points the application at it.
 * Needs a reachable server: set TEST_DATABASE_URL (default postgres://localhost/postgres). Must run before the
 * application code touches the database, so import this first and call it in `before`.
 */
export async function useTestDatabase(): Promise<{ close: () => Promise<void> }> {
  const adminUrl = process.env.TEST_DATABASE_URL ?? "postgres://localhost/postgres";
  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  const name = `pg_test_${process.pid}_${Date.now()}`;
  await admin.query(`CREATE DATABASE ${name}`);

  const url = new URL(adminUrl);
  url.pathname = `/${name}`;
  process.env.DATABASE_URL = url.toString();
  process.env.SESSION_SECRET ??= "test-session-secret-test-session-secret";
  process.env.DATA_ENCRYPTION_KEY ??= "test-encryption-key-test-encryption-key";
  process.env.LINE_POLLER = "off";

  return {
    async close() {
      const pool = (globalThis as { __pgPool?: { end: () => Promise<void> } }).__pgPool;
      await pool?.end().catch(() => undefined);
      await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
      await admin.end();
    },
  };
}
