import { LOGIN_LOCK_MS, LOGIN_MAX_FAILS } from "@/config/constants";
import type { LoginAttempt } from "../models/session.model";

const attempts = new Map<string, LoginAttempt>();

export function isLocked(key: string): boolean {
  const attempt = attempts.get(key);
  if (!attempt) return false;
  if (attempt.lockedUntil && attempt.lockedUntil <= Date.now()) {
    attempts.delete(key);
    return false;
  }
  return attempt.lockedUntil > Date.now();
}

export function recordFailure(key: string): void {
  const attempt = attempts.get(key) ?? { fails: 0, lockedUntil: 0 };
  attempt.fails += 1;
  if (attempt.fails >= LOGIN_MAX_FAILS) attempt.lockedUntil = Date.now() + LOGIN_LOCK_MS;
  attempts.set(key, attempt);
}

export function clearFailures(key: string): void {
  attempts.delete(key);
}
