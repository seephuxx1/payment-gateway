import { query } from "@/shared/db";
import type { LineSession, LineStatus } from "../models/line.model";

const SESSION_KEY = "line_session";
const STATUS_KEY = "line_status";

async function readSetting<T>(key: string): Promise<T | null> {
  const { rows } = await query<{ value: string }>("SELECT value FROM settings WHERE key = $1", [key]);
  if (!rows[0]) return null;
  try {
    return JSON.parse(rows[0].value) as T;
  } catch {
    return null;
  }
}

async function writeSetting(key: string, value: unknown): Promise<void> {
  await query(
    `INSERT INTO settings (key, value) VALUES ($1, $2)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [key, JSON.stringify(value)],
  );
}

export const getLineSession = () => readSetting<LineSession>(SESSION_KEY);
export const saveLineSession = (session: LineSession) => writeSetting(SESSION_KEY, session);
export const getLineStatus = () => readSetting<LineStatus>(STATUS_KEY);
export const saveLineStatus = (status: LineStatus) => writeSetting(STATUS_KEY, status);

export async function clearLineSession(): Promise<void> {
  await query("DELETE FROM settings WHERE key = ANY($1)", [[SESSION_KEY, STATUS_KEY]]);
}
