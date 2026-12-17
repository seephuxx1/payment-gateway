/** `step: "code"` means the password was right and a 2FA code is still needed. */
export type ActionState = { ok?: boolean; error?: string; step?: "code" } | null;

export interface AuthFailure {
  ok: false;
  error: string;
}
