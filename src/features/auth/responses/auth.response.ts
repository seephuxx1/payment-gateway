export type ActionState = { ok?: boolean; error?: string } | null;

export interface AuthFailure {
  ok: false;
  error: string;
}
