import { query } from "@/shared/db";
import { decryptText, encryptText } from "@/shared/security/crypto";
import type { LineConnectionState, LineSession, LineStatus } from "../models/line.model";

interface ConnectionRow {
  merchant_id: number;
  session_enc: string;
  state: LineConnectionState;
  message: string | null;
  last_poll_at: number;
  last_deposit_at: number | null;
  started_at: number | null;
  build: string | null;
  updated_at: number;
}

function parseSession(encrypted: string): LineSession | null {
  const plain = decryptText(encrypted);
  if (!plain) return null;
  try {
    return JSON.parse(plain) as LineSession;
  } catch {
    return null;
  }
}

async function getConnection(merchantId: number): Promise<ConnectionRow | undefined> {
  const { rows } = await query<ConnectionRow>("SELECT * FROM merchant_line_connections WHERE merchant_id = $1", [
    merchantId,
  ]);
  return rows[0];
}

export async function getLineSession(merchantId: number): Promise<LineSession | null> {
  const row = await getConnection(merchantId);
  return row ? parseSession(row.session_enc) : null;
}

export async function saveLineSession(merchantId: number, session: LineSession): Promise<void> {
  await query(
    `INSERT INTO merchant_line_connections (merchant_id, session_enc, state, message, last_poll_at, updated_at)
     VALUES ($1, $2, 'ok', 'รอการตรวจสอบครั้งแรก', 0, $3)
     ON CONFLICT (merchant_id) DO UPDATE
       SET session_enc = EXCLUDED.session_enc, state = 'ok', message = EXCLUDED.message,
           last_poll_at = 0, updated_at = EXCLUDED.updated_at`,
    [merchantId, encryptText(JSON.stringify(session)), Date.now()],
  );
}

export async function getLineStatus(merchantId: number): Promise<LineStatus | null> {
  const row = await getConnection(merchantId);
  if (!row) return null;
  return {
    state: row.state,
    message: row.message ?? undefined,
    lastPollAt: row.last_poll_at,
    lastDepositAt: row.last_deposit_at ?? undefined,
    startedAt: row.started_at ?? undefined,
    build: row.build ?? undefined,
    updatedAt: row.updated_at,
  };
}

export async function saveLineStatus(merchantId: number, status: LineStatus): Promise<void> {
  await query(
    `UPDATE merchant_line_connections
     SET state = $2, message = $3, last_poll_at = $4, last_deposit_at = $5, started_at = $6, build = $7
     WHERE merchant_id = $1`,
    [
      merchantId,
      status.state,
      status.message ?? null,
      status.lastPollAt,
      status.lastDepositAt ?? null,
      status.startedAt ?? null,
      status.build ?? null,
    ],
  );
}

export async function clearLineSession(merchantId: number): Promise<void> {
  await query("DELETE FROM merchant_line_connections WHERE merchant_id = $1", [merchantId]);
}

export async function listConnectedMerchantIds(): Promise<number[]> {
  const { rows } = await query<{ merchant_id: number }>(
    `SELECT c.merchant_id FROM merchant_line_connections c
     JOIN merchants m ON m.id = c.merchant_id
     WHERE m.status = 'active' ORDER BY c.merchant_id`,
  );
  return rows.map((row) => row.merchant_id);
}
