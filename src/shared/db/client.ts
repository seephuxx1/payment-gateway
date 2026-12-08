import { createHash } from "node:crypto";
import { Pool, types, type PoolClient, type QueryResultRow } from "pg";
import { SCHEMA_LOCK_ID } from "@/config/constants";
import { env } from "@/config/env";
import { migrateToFeatures } from "./feature-migration";
import { migrateLegacyData } from "./legacy-migration";
import { FEATURE_TABLES, LEDGER_TABLES, SCHEMA_VERSION, TENANCY_TABLES, TENANT_CONSTRAINTS } from "./schema";

types.setTypeParser(20, (value) => Number(value));

interface DbGlobals {
  __pgPool?: Pool;
  __pgReady?: Promise<void>;
  __pgSchemaKey?: string;
}

const globals = globalThis as unknown as DbGlobals;
const SCHEMA_KEY = createHash("sha256")
  .update([SCHEMA_VERSION, TENANCY_TABLES, LEDGER_TABLES, FEATURE_TABLES, TENANT_CONSTRAINTS].join("\n"))
  .digest("hex");

function pool(): Pool {
  if (!globals.__pgPool) {
    globals.__pgPool = new Pool({ connectionString: env.databaseUrl, max: 10 });
  }
  return globals.__pgPool;
}

function ready(): Promise<void> {
  if (globals.__pgSchemaKey !== SCHEMA_KEY) {
    globals.__pgReady = undefined;
    globals.__pgSchemaKey = SCHEMA_KEY;
  }
  if (!globals.__pgReady) {
    globals.__pgReady = (async () => {
      const client = await pool().connect();
      try {
        await client.query("SELECT pg_advisory_lock($1)", [SCHEMA_LOCK_ID]);
        await client.query(TENANCY_TABLES);
        await client.query(LEDGER_TABLES);
        await client.query(FEATURE_TABLES);
        await migrateLegacyData(client);
        await migrateToFeatures(client);
        await client.query(TENANT_CONSTRAINTS);
      } finally {
        await client.query("SELECT pg_advisory_unlock($1)", [SCHEMA_LOCK_ID]).catch(() => {});
        client.release();
      }
    })().catch((error) => {
      globals.__pgReady = undefined;
      throw error;
    });
  }
  return globals.__pgReady;
}

export async function query<R extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []) {
  await ready();
  return pool().query<R>(text, params);
}

export async function transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  await ready();
  const client = await pool().connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "23505";
}
