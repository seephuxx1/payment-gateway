// กัน brute force: ผิดครบ 5 ครั้งต่อชื่อผู้ใช้ จะล็อก 10 นาที
// (เก็บในหน่วยความจำของ process — รีสตาร์ตแล้วรีเซ็ต; ถ้า deploy หลายเครื่องควรย้ายไป DB/Redis)
const MAX_FAILS = 5;
const LOCK_MS = 10 * 60 * 1000;
const attempts = new Map<string, { fails: number; lockedUntil: number }>();

export function isLocked(key: string): boolean {
  const a = attempts.get(key);
  if (!a) return false;
  if (a.lockedUntil && a.lockedUntil <= Date.now()) {
    attempts.delete(key);
    return false;
  }
  return a.lockedUntil > Date.now();
}

export function recordFailure(key: string): void {
  const a = attempts.get(key) ?? { fails: 0, lockedUntil: 0 };
  a.fails += 1;
  if (a.fails >= MAX_FAILS) a.lockedUntil = Date.now() + LOCK_MS;
  attempts.set(key, a);
}

export function clearFailures(key: string): void {
  attempts.delete(key);
}
