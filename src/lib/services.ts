import type { PoolClient } from "pg";
import { isUniqueViolation, query, tx } from "./db";
import { maskMatchesAccount, parseBankMessage } from "./parse-bank-message";

export const DEPOSIT_TTL_MS = 15 * 60 * 1000;
export const MIN_DEPOSIT_SATANG = 1_000; // 10 บาท
export const MAX_DEPOSIT_SATANG = 5_000_000; // 50,000 บาท

// lock id สำหรับ serialize การสร้างคำขอฝาก/ประมวลผลข้อความธนาคาร
const MONEY_LOCK = 727002;

export type UserRow = {
  id: number;
  username: string | null;
  password_hash: string | null;
  first_name: string;
  last_name: string;
  bank: string;
  account_no: string;
  balance_satang: number;
  created_at: number;
};

export type DepositRow = {
  id: number;
  user_id: number;
  base_satang: number;
  amount_satang: number;
  status: "pending" | "paid" | "expired";
  created_at: number;
  expires_at: number;
  paid_at: number | null;
};

export type Receiver = { bank: string; accountNo: string; accountName: string };

// ───────── settings: บัญชีผู้รับเงินของเจ้าของร้าน ─────────

const RECEIVER_KEYS = ["receiver_bank", "receiver_account_no", "receiver_account_name"];

async function readReceiver(
  q: (text: string, params: unknown[]) => Promise<{ rows: { key: string; value: string }[] }>,
): Promise<Receiver | null> {
  const { rows } = await q("SELECT key, value FROM settings WHERE key = ANY($1)", [RECEIVER_KEYS]);
  const m = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  if (!m.receiver_bank || !m.receiver_account_no || !m.receiver_account_name) return null;
  return {
    bank: m.receiver_bank,
    accountNo: m.receiver_account_no,
    accountName: m.receiver_account_name,
  };
}

export function getReceiver(): Promise<Receiver | null> {
  return readReceiver((t, p) => query<{ key: string; value: string }>(t, p));
}

export async function saveReceiver(r: Receiver): Promise<void> {
  await tx(async (c) => {
    for (const [key, value] of [
      ["receiver_bank", r.bank],
      ["receiver_account_no", r.accountNo],
      ["receiver_account_name", r.accountName],
    ]) {
      await c.query(
        `INSERT INTO settings (key, value) VALUES ($1, $2)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
        [key, value],
      );
    }
  });
}

// ───────── users ─────────

export async function registerUser(input: {
  firstName: string;
  lastName: string;
  bank: string;
  accountNo: string;
  /** ไม่ส่ง = ผู้ใช้ที่หน้าบ้านภายนอกจัดการ login เอง (ผ่าน /api/users) */
  username?: string;
  passwordHash?: string;
}): Promise<
  | { ok: true; user: UserRow }
  | { ok: false; error: "duplicate_account" | "duplicate_username" }
> {
  try {
    const { rows } = await query<UserRow>(
      `INSERT INTO users (first_name, last_name, bank, account_no, username, password_hash, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [
        input.firstName,
        input.lastName,
        input.bank,
        input.accountNo,
        input.username ?? null,
        input.passwordHash ?? null,
        Date.now(),
      ],
    );
    return { ok: true, user: rows[0] };
  } catch (err) {
    if (isUniqueViolation(err)) {
      const constraint = (err as { constraint?: string }).constraint;
      return {
        ok: false,
        error: constraint === "users_username_key" ? "duplicate_username" : "duplicate_account",
      };
    }
    throw err;
  }
}

export async function findUserByUsername(username: string): Promise<UserRow | undefined> {
  const { rows } = await query<UserRow>("SELECT * FROM users WHERE username = $1", [username]);
  return rows[0];
}

export async function getUser(id: number): Promise<UserRow | undefined> {
  const { rows } = await query<UserRow>("SELECT * FROM users WHERE id = $1", [id]);
  return rows[0];
}

// ───────── deposits ─────────

/**
 * สร้างคำขอฝากเงิน: บวกเศษสตางค์ 1–99 เข้ากับยอดหลัก
 * ให้ยอดที่ต้องโอนไม่ซ้ำกับคำขอ pending อื่น (บังคับซ้ำที่ระดับ DB ด้วย unique index)
 */
export function createDeposit(
  userId: number,
  baseSatang: number,
): Promise<
  | { ok: true; deposit: DepositRow; receiver: Receiver }
  | { ok: false; error: "no_free_amount" | "receiver_not_configured" }
> {
  return tx(async (c) => {
    await c.query("SELECT pg_advisory_xact_lock($1)", [MONEY_LOCK]);

    const receiver = await readReceiver((t, p) => c.query(t, p));
    if (!receiver) return { ok: false, error: "receiver_not_configured" } as const;

    const now = Date.now();
    await c.query(
      "UPDATE deposits SET status = 'expired' WHERE status = 'pending' AND expires_at < $1",
      [now],
    );

    const taken = new Set(
      (
        await c.query<{ amount_satang: number }>(
          `SELECT amount_satang FROM deposits
           WHERE status = 'pending' AND amount_satang BETWEEN $1 AND $2`,
          [baseSatang + 1, baseSatang + 99],
        )
      ).rows.map((r) => r.amount_satang),
    );
    const free: number[] = [];
    for (let off = 1; off <= 99; off++) {
      if (!taken.has(baseSatang + off)) free.push(baseSatang + off);
    }
    if (free.length === 0) return { ok: false, error: "no_free_amount" } as const;

    const amount = free[Math.floor(Math.random() * free.length)];
    const { rows } = await c.query<DepositRow>(
      `INSERT INTO deposits (user_id, base_satang, amount_satang, created_at, expires_at)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [userId, baseSatang, amount, now, now + DEPOSIT_TTL_MS],
    );
    return { ok: true, deposit: rows[0], receiver } as const;
  });
}

export async function getDeposit(id: number): Promise<DepositRow | undefined> {
  await query(
    "UPDATE deposits SET status = 'expired' WHERE id = $1 AND status = 'pending' AND expires_at < $2",
    [id, Date.now()],
  );
  const { rows } = await query<DepositRow>("SELECT * FROM deposits WHERE id = $1", [id]);
  return rows[0];
}

/** คำขอฝากที่ยัง pending และยังไม่หมดอายุของ user (ไว้ให้หน้าจอกลับมาแสดงหน้าโอนเงินต่อได้) */
export async function getActiveDeposit(userId: number): Promise<DepositRow | undefined> {
  const { rows } = await query<DepositRow>(
    `SELECT * FROM deposits
     WHERE user_id = $1 AND status = 'pending' AND expires_at >= $2
     ORDER BY id DESC LIMIT 1`,
    [userId, Date.now()],
  );
  return rows[0];
}

/** ประวัติการฝากล่าสุดของ user (ปรับรายการ pending ที่หมดเวลาเป็น expired ก่อน) */
export async function listUserDeposits(userId: number, limit = 5): Promise<DepositRow[]> {
  await query(
    "UPDATE deposits SET status = 'expired' WHERE user_id = $1 AND status = 'pending' AND expires_at < $2",
    [userId, Date.now()],
  );
  const { rows } = await query<DepositRow>(
    "SELECT * FROM deposits WHERE user_id = $1 ORDER BY id DESC LIMIT $2",
    [userId, limit],
  );
  return rows;
}

// ───────── bank events (webhook จากมือถือ/ตัวดักแจ้งเตือน) ─────────

export type BankEventResult =
  | { result: "duplicate" }
  | { result: "unparsed" }
  | { result: "ignored"; reason: string }
  | { result: "unmatched"; reason: string }
  | { result: "matched"; depositId: number; userId: number; creditedSatang: number };

/**
 * รับข้อความแจ้งเตือนของธนาคาร -> ถ้าเป็นเงินเข้าและยอดตรงกับคำขอ pending
 * ที่ยังไม่หมดอายุ ให้ mark paid และเพิ่มเครดิตให้ user (ทั้งหมดใน transaction เดียว)
 *
 * หมายเหตุ: ข้อความแจ้งเตือนไม่มีชื่อ/เลขบัญชีผู้โอน จึงจับคู่ด้วย "ยอดเศษสตางค์ไม่ซ้ำ" เท่านั้น
 */
export function processBankEvent(input: {
  eventId: string;
  text: string;
}): Promise<BankEventResult> {
  const parsed = parseBankMessage(input.text);

  return tx(async (c: PoolClient): Promise<BankEventResult> => {
    await c.query("SELECT pg_advisory_xact_lock($1)", [MONEY_LOCK]);
    const now = Date.now();

    /** บันทึก event; คืน false ถ้า eventId เคยมีแล้ว (ซ้ำ) */
    const insertEvent = async (
      kind: string,
      amount: number,
      status: "matched" | "unmatched" | "ignored",
      note: string | null,
      depositId: number | null,
    ) => {
      const r = await c.query(
        `INSERT INTO bank_events
           (event_id, kind, amount_satang, raw_text, received_at, status, note, deposit_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (event_id) DO NOTHING`,
        [input.eventId, kind, amount, input.text, now, status, note, depositId],
      );
      return (r.rowCount ?? 0) > 0;
    };

    if (!parsed) {
      return (await insertEvent("unknown", 0, "ignored", "parse_failed", null))
        ? { result: "unparsed" }
        : { result: "duplicate" };
    }

    if (parsed.kind !== "deposit") {
      return (await insertEvent(parsed.kind, parsed.amountSatang, "ignored", "not_a_deposit", null))
        ? { result: "ignored", reason: "not_a_deposit" }
        : { result: "duplicate" };
    }

    const receiver = await readReceiver((t, p) => c.query(t, p));
    if (receiver && !maskMatchesAccount(parsed.accountMask, receiver.accountNo)) {
      return (await insertEvent("deposit", parsed.amountSatang, "ignored", "wrong_account", null))
        ? { result: "ignored", reason: "wrong_account" }
        : { result: "duplicate" };
    }

    const { rows } = await c.query<DepositRow>(
      `SELECT * FROM deposits
       WHERE status = 'pending' AND amount_satang = $1 AND expires_at >= $2
       FOR UPDATE`,
      [parsed.amountSatang, now],
    );
    const dep = rows[0];

    if (!dep) {
      return (await insertEvent("deposit", parsed.amountSatang, "unmatched", "no_pending_deposit", null))
        ? { result: "unmatched", reason: "no_pending_deposit" }
        : { result: "duplicate" };
    }

    if (!(await insertEvent("deposit", parsed.amountSatang, "matched", null, dep.id))) {
      return { result: "duplicate" };
    }

    await c.query("UPDATE deposits SET status = 'paid', paid_at = $1 WHERE id = $2", [now, dep.id]);
    await c.query("UPDATE users SET balance_satang = balance_satang + $1 WHERE id = $2", [
      parsed.amountSatang,
      dep.user_id,
    ]);
    await c.query(
      `INSERT INTO ledger (user_id, delta_satang, reason, deposit_id, created_at)
       VALUES ($1, $2, 'deposit', $3, $4)`,
      [dep.user_id, parsed.amountSatang, dep.id, now],
    );

    return {
      result: "matched",
      depositId: dep.id,
      userId: dep.user_id,
      creditedSatang: parsed.amountSatang,
    };
  });
}

// ───────── ข้อมูลสำหรับหน้าภาพรวม ─────────

export type Overview = {
  /** เวลาที่ query (ms) ใช้เทียบหมดอายุตอนแสดงผล */
  now: number;
  users: number;
  totalBalanceSatang: number;
  paidTodayCount: number;
  paidTodaySatang: number;
  pending: number;
  unmatched: number;
  recentDeposits: (DepositRow & { first_name: string; last_name: string })[];
  recentEvents: {
    id: number;
    kind: string;
    amount_satang: number;
    raw_text: string;
    received_at: number;
    status: "matched" | "unmatched" | "ignored";
    note: string | null;
    deposit_id: number | null;
  }[];
};

const BKK_OFFSET_MS = 7 * 3600 * 1000;
const DAY_MS = 86400 * 1000;

export async function getOverview(): Promise<Overview> {
  const now = Date.now();
  // เที่ยงคืนวันนี้ตามเวลาไทย
  const startOfToday = Math.floor((now + BKK_OFFSET_MS) / DAY_MS) * DAY_MS - BKK_OFFSET_MS;

  const [stats, deposits, events] = await Promise.all([
    query<{
      users: number;
      total_balance: number;
      paid_today_count: number;
      paid_today_sum: number;
      pending: number;
      unmatched: number;
    }>(
      `SELECT
         (SELECT count(*) FROM users)                                              AS users,
         (SELECT COALESCE(sum(balance_satang), 0)::bigint FROM users)              AS total_balance,
         (SELECT count(*) FROM deposits WHERE status = 'paid' AND paid_at >= $1)   AS paid_today_count,
         (SELECT COALESCE(sum(amount_satang), 0)::bigint FROM deposits
            WHERE status = 'paid' AND paid_at >= $1)                               AS paid_today_sum,
         (SELECT count(*) FROM deposits WHERE status = 'pending' AND expires_at >= $2) AS pending,
         (SELECT count(*) FROM bank_events WHERE status = 'unmatched')             AS unmatched`,
      [startOfToday, now],
    ),
    query<DepositRow & { first_name: string; last_name: string }>(
      `SELECT d.*, u.first_name, u.last_name
       FROM deposits d JOIN users u ON u.id = d.user_id
       ORDER BY d.id DESC LIMIT 10`,
    ),
    query<Overview["recentEvents"][number]>(
      `SELECT id, kind, amount_satang, raw_text, received_at, status, note, deposit_id
       FROM bank_events ORDER BY id DESC LIMIT 10`,
    ),
  ]);

  const s = stats.rows[0];
  return {
    now,
    users: s.users,
    totalBalanceSatang: s.total_balance,
    paidTodayCount: s.paid_today_count,
    paidTodaySatang: s.paid_today_sum,
    pending: s.pending,
    unmatched: s.unmatched,
    recentDeposits: deposits.rows,
    recentEvents: events.rows,
  };
}
