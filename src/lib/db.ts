import { createHash } from "node:crypto";
import { Pool, types, type PoolClient, type QueryResultRow } from "pg";

// BIGINT (int8) -> number  (ยอดเงินเป็นสตางค์/เวลาเป็น ms ยังไม่เกิน 2^53)
types.setTypeParser(20, (v) => Number(v));

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  first_name      TEXT   NOT NULL,
  last_name       TEXT   NOT NULL,
  bank            TEXT   NOT NULL,
  account_no      TEXT   NOT NULL,
  balance_satang  BIGINT NOT NULL DEFAULT 0 CHECK (balance_satang >= 0),
  created_at      BIGINT NOT NULL,
  UNIQUE (bank, account_no)
);

-- login ของลูกค้า (เพิ่มภายหลัง จึงใช้ ALTER เพื่อให้ DB ที่สร้างไว้แล้วอัปเดตได้)
ALTER TABLE users ADD COLUMN IF NOT EXISTS username TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS users_username_key ON users(username);

CREATE TABLE IF NOT EXISTS settings (
  key    TEXT PRIMARY KEY,
  value  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS deposits (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id        BIGINT NOT NULL REFERENCES users(id),
  base_satang    BIGINT NOT NULL,
  amount_satang  BIGINT NOT NULL,           -- ยอดที่ลูกค้าต้องโอน (รวมเศษสตางค์ไม่ซ้ำ)
  status         TEXT   NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending','paid','expired')),
  created_at     BIGINT NOT NULL,
  expires_at     BIGINT NOT NULL,
  paid_at        BIGINT
);
-- ระดับ DB: ห้ามมี pending สองรายการที่ยอดเท่ากัน
CREATE UNIQUE INDEX IF NOT EXISTS deposits_pending_amount
  ON deposits(amount_satang) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS bank_events (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_id       TEXT   NOT NULL UNIQUE,    -- กันประมวลผลซ้ำ
  kind           TEXT   NOT NULL,
  amount_satang  BIGINT NOT NULL,
  raw_text       TEXT   NOT NULL,
  received_at    BIGINT NOT NULL,
  status         TEXT   NOT NULL CHECK (status IN ('matched','unmatched','ignored')),
  note           TEXT,
  deposit_id     BIGINT REFERENCES deposits(id)
);

CREATE TABLE IF NOT EXISTS ledger (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id       BIGINT NOT NULL REFERENCES users(id),
  delta_satang  BIGINT NOT NULL,
  reason        TEXT   NOT NULL,
  deposit_id    BIGINT REFERENCES deposits(id),
  created_at    BIGINT NOT NULL
);
`;

// เก็บ pool ไว้ที่ globalThis กันเปิดซ้ำตอน HMR ใน dev
const g = globalThis as unknown as {
  __pgPool?: Pool;
  __pgReady?: Promise<void>;
  __pgSchemaKey?: string;
};

// ผูก "สร้างตารางแล้ว" กับเนื้อหา SCHEMA — ถ้าแก้ SCHEMA (เช่น เพิ่มคอลัมน์) ระหว่างที่เซิร์ฟเวอร์ dev
// ยังรันอยู่ จะรัน migration ใหม่เองในคำขอถัดไป ไม่ต้อง restart
const SCHEMA_KEY = createHash("sha256").update(SCHEMA).digest("hex");

function pool(): Pool {
  if (!g.__pgPool) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    g.__pgPool = new Pool({ connectionString: url, max: 10 });
  }
  return g.__pgPool;
}

// สร้างตารางครั้งเดียวต่อ process (ใช้ advisory lock กันหลาย process สร้างพร้อมกัน)
function ready(): Promise<void> {
  if (g.__pgSchemaKey !== SCHEMA_KEY) {
    g.__pgReady = undefined;
    g.__pgSchemaKey = SCHEMA_KEY;
  }
  if (!g.__pgReady) {
    g.__pgReady = (async () => {
      const c = await pool().connect();
      try {
        await c.query("SELECT pg_advisory_lock(727001)");
        await c.query(SCHEMA);
      } finally {
        await c.query("SELECT pg_advisory_unlock(727001)").catch(() => {});
        c.release();
      }
    })().catch((err) => {
      g.__pgReady = undefined;
      throw err;
    });
  }
  return g.__pgReady;
}

export async function query<R extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = [],
) {
  await ready();
  return pool().query<R>(text, params);
}

/** รัน fn ใน transaction เดียว */
export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  await ready();
  const c = await pool().connect();
  try {
    await c.query("BEGIN");
    const result = await fn(c);
    await c.query("COMMIT");
    return result;
  } catch (err) {
    await c.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    c.release();
  }
}

export function isUniqueViolation(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: string }).code === "23505";
}
