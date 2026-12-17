import { cookies } from "next/headers";
import { ADMIN_2FA_COOKIE_NAME, ADMIN_2FA_TTL_MS } from "@/config/constants";
import { env } from "@/config/env";
import { query } from "@/shared/db";
import { decryptText, encryptText, sha256Hex } from "@/shared/security/crypto";
import { safeEqual, signSession } from "@/shared/security/signature";
import { generateRecoveryCodes, generateTotpSecret, stepAt, verifyTotp } from "@/shared/security/totp";

const normalizeRecovery = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "");
const hashRecovery = (code: string) => sha256Hex(normalizeRecovery(code));

interface TotpRow {
  totp_secret: string | null;
  totp_enabled_at: number | null;
  totp_last_step: string;
  recovery_hashes: string[];
}

async function readRow(memberId: number): Promise<TotpRow | undefined> {
  const { rows } = await query<TotpRow>(
    "SELECT totp_secret, totp_enabled_at, totp_last_step, recovery_hashes FROM merchant_members WHERE id = $1",
    [memberId],
  );
  return rows[0];
}

/** Starts (or restarts) setting up 2FA: a fresh secret is kept, but not active until a code from the app proves it works. */
export async function beginEnrollment(memberId: number): Promise<{ ok: true; secret: string } | { ok: false }> {
  const row = await readRow(memberId);
  if (!row || row.totp_enabled_at) return { ok: false };
  const secret = generateTotpSecret();
  await query("UPDATE merchant_members SET totp_secret = $2, totp_last_step = 0 WHERE id = $1", [
    memberId,
    encryptText(secret),
  ]);
  return { ok: true, secret };
}

export async function pendingSecret(memberId: number): Promise<string | null> {
  const row = await readRow(memberId);
  if (!row?.totp_secret || row.totp_enabled_at) return null;
  return decryptText(row.totp_secret);
}

export type ConfirmResult = { ok: true; recoveryCodes: string[] } | { ok: false; error: "no_pending" | "bad_code" };

export async function confirmEnrollment(memberId: number, code: string, now = Date.now()): Promise<ConfirmResult> {
  const secret = await pendingSecret(memberId);
  if (!secret) return { ok: false, error: "no_pending" };
  const step = verifyTotp(secret, code, now);
  if (step === null) return { ok: false, error: "bad_code" };
  const recoveryCodes = generateRecoveryCodes();
  await query(
    `UPDATE merchant_members SET totp_enabled_at = $2, totp_last_step = $3, recovery_hashes = $4
     WHERE id = $1 AND totp_enabled_at IS NULL`,
    [memberId, now, step, recoveryCodes.map(hashRecovery)],
  );
  return { ok: true, recoveryCodes };
}

/** A login code from the app, or one of the recovery codes (each works once). */
export async function verifySecondFactor(memberId: number, input: string, now = Date.now()): Promise<boolean> {
  const row = await readRow(memberId);
  if (!row?.totp_secret || !row.totp_enabled_at) return false;
  const secret = decryptText(row.totp_secret);
  if (!secret) return false;

  const step = verifyTotp(secret, input, now, Number(row.totp_last_step));
  if (step !== null) {
    // Only one request may claim a step, so the same code cannot be replayed even in parallel.
    const claimed = await query(
      "UPDATE merchant_members SET totp_last_step = $2 WHERE id = $1 AND totp_last_step < $2",
      [memberId, step],
    );
    return (claimed.rowCount ?? 0) > 0;
  }

  if (normalizeRecovery(input).length === 10) {
    const used = await query(
      `UPDATE merchant_members SET recovery_hashes = array_remove(recovery_hashes, $2)
       WHERE id = $1 AND $2 = ANY(recovery_hashes)`,
      [memberId, hashRecovery(input)],
    );
    return (used.rowCount ?? 0) > 0;
  }
  return false;
}

export async function regenerateRecoveryCodes(memberId: number): Promise<string[]> {
  const codes = generateRecoveryCodes();
  await query("UPDATE merchant_members SET recovery_hashes = $2 WHERE id = $1 AND totp_enabled_at IS NOT NULL", [
    memberId,
    codes.map(hashRecovery),
  ]);
  return codes;
}

export async function clearTwoFactor(memberId: number, merchantId?: number): Promise<boolean> {
  const result = await query(
    `UPDATE merchant_members SET totp_secret = NULL, totp_enabled_at = NULL, totp_last_step = 0, recovery_hashes = '{}'
     WHERE id = $1 AND ($2::bigint IS NULL OR merchant_id = $2)`,
    [memberId, merchantId ?? null],
  );
  return (result.rowCount ?? 0) > 0;
}

export const currentStep = () => stepAt(Date.now());

/** After the password is right but before the code is: a short-lived signed cookie names who is half signed in. */
export async function setPendingLogin(memberId: number): Promise<void> {
  const payload = `${memberId}.${Date.now() + ADMIN_2FA_TTL_MS}`;
  (await cookies()).set(ADMIN_2FA_COOKIE_NAME, `${payload}.${signSession(`2fa:${payload}`)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.isProduction,
    path: "/",
    maxAge: ADMIN_2FA_TTL_MS / 1000,
  });
}

export async function readPendingLogin(): Promise<number | null> {
  const value = (await cookies()).get(ADMIN_2FA_COOKIE_NAME)?.value;
  if (!value) return null;
  const [id, expiry, signature] = value.split(".");
  if (!id || !expiry || !signature || !/^\d+$/.test(id) || !/^\d+$/.test(expiry)) return null;
  if (Number(expiry) <= Date.now() || !safeEqual(signature, signSession(`2fa:${id}.${expiry}`))) return null;
  return Number(id);
}

export async function clearPendingLogin(): Promise<void> {
  (await cookies()).delete(ADMIN_2FA_COOKIE_NAME);
}
