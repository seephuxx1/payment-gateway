import { query, transaction } from "@/shared/db";
import type { Receiver } from "../models/receiver.model";
import type { SaveReceiverRequest } from "../requests/save-receiver.request";

type Queryable = (text: string, params: unknown[]) => Promise<{ rows: { key: string; value: string }[] }>;

const RECEIVER_KEYS = ["receiver_bank", "receiver_account_no", "receiver_account_name"];

export async function readReceiver(run: Queryable): Promise<Receiver | null> {
  const { rows } = await run("SELECT key, value FROM settings WHERE key = ANY($1)", [RECEIVER_KEYS]);
  const settings = Object.fromEntries(rows.map((row) => [row.key, row.value]));
  if (!settings.receiver_bank || !settings.receiver_account_no || !settings.receiver_account_name) return null;
  return {
    bank: settings.receiver_bank,
    accountNo: settings.receiver_account_no,
    accountName: settings.receiver_account_name,
  };
}

export function getReceiver(): Promise<Receiver | null> {
  return readReceiver((text, params) => query<{ key: string; value: string }>(text, params));
}

export async function saveReceiver(receiver: SaveReceiverRequest): Promise<void> {
  await transaction(async (client) => {
    for (const [key, value] of [
      ["receiver_bank", receiver.bank],
      ["receiver_account_no", receiver.accountNo],
      ["receiver_account_name", receiver.accountName],
    ]) {
      await client.query(
        `INSERT INTO settings (key, value) VALUES ($1, $2)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
        [key, value],
      );
    }
  });
}
