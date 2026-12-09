import { query } from "@/shared/db";
import { decryptText, encryptText } from "@/shared/security/crypto";
import type { LineConnectionState, LineSession, LineStatus } from "../models/line.model";

interface ConnectionRow {
  receiver_id: number;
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

export interface ConnectionRef {
  receiverId: number;
  merchantId: number;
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

function toStatus(row: ConnectionRow): LineStatus {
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

async function getConnection(receiverId: number): Promise<ConnectionRow | undefined> {
  const { rows } = await query<ConnectionRow>("SELECT * FROM receiver_connections WHERE receiver_id = $1", [
    receiverId,
  ]);
  return rows[0];
}

export async function getLineSession(receiverId: number): Promise<LineSession | null> {
  const row = await getConnection(receiverId);
  return row ? parseSession(row.session_enc) : null;
}

export async function saveLineSession(merchantId: number, receiverId: number, session: LineSession): Promise<void> {
  await query(
    `INSERT INTO receiver_connections
       (receiver_id, merchant_id, session_enc, state, message, last_poll_at, updated_at, processed_until)
     VALUES ($1, $2, $3, 'ok', 'รอการตรวจสอบครั้งแรก', 0, $4, $4)
     ON CONFLICT (receiver_id) DO UPDATE
       SET session_enc = EXCLUDED.session_enc, state = 'ok', message = EXCLUDED.message,
           processed_until = COALESCE(
             receiver_connections.processed_until,
             NULLIF(receiver_connections.last_poll_at, 0),
             receiver_connections.updated_at
           ),
           last_poll_at = 0, updated_at = EXCLUDED.updated_at`,
    [receiverId, merchantId, encryptText(JSON.stringify(session)), Date.now()],
  );
}

/** Where catch-up should resume: the newest bank message already handled (or when the connection began). */
export async function getProcessedUntil(receiverId: number): Promise<number> {
  const { rows } = await query<{ processed_until: number | null; last_poll_at: number; updated_at: number }>(
    "SELECT processed_until, last_poll_at, updated_at FROM receiver_connections WHERE receiver_id = $1",
    [receiverId],
  );
  const row = rows[0];
  if (!row) return Date.now();
  return Number(row.processed_until ?? (row.last_poll_at || row.updated_at));
}

export async function advanceProcessedUntil(receiverId: number, at: number): Promise<void> {
  await query(
    "UPDATE receiver_connections SET processed_until = GREATEST(COALESCE(processed_until, 0), $2) WHERE receiver_id = $1",
    [receiverId, at],
  );
}

export interface MerchantConnection {
  receiverId: number;
  session: LineSession | null;
  status: LineStatus;
}

export async function listMerchantConnections(merchantId: number): Promise<MerchantConnection[]> {
  const { rows } = await query<ConnectionRow>("SELECT * FROM receiver_connections WHERE merchant_id = $1", [
    merchantId,
  ]);
  return rows.map((row) => ({
    receiverId: row.receiver_id,
    session: parseSession(row.session_enc),
    status: toStatus(row),
  }));
}

export async function saveLineStatus(receiverId: number, status: LineStatus): Promise<void> {
  await query(
    `UPDATE receiver_connections
     SET state = $2, message = $3, last_poll_at = $4, last_deposit_at = $5, started_at = $6, build = $7
     WHERE receiver_id = $1`,
    [
      receiverId,
      status.state,
      status.message ?? null,
      status.lastPollAt,
      status.lastDepositAt ?? null,
      status.startedAt ?? null,
      status.build ?? null,
    ],
  );
}

export async function clearLineSession(merchantId: number, receiverId: number): Promise<void> {
  await query("DELETE FROM receiver_connections WHERE merchant_id = $1 AND receiver_id = $2", [merchantId, receiverId]);
}

export async function listConnectedReceivers(): Promise<ConnectionRef[]> {
  const { rows } = await query<{ receiver_id: number; merchant_id: number }>(
    `SELECT c.receiver_id, c.merchant_id FROM receiver_connections c
     JOIN merchants m ON m.id = c.merchant_id
     JOIN receiver_accounts r ON r.id = c.receiver_id
     WHERE m.status = 'active' AND r.active ORDER BY c.receiver_id`,
  );
  return rows.map((row) => ({ receiverId: row.receiver_id, merchantId: row.merchant_id }));
}
