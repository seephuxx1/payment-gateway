import { API_RATE_LIMIT_PER_MINUTE } from "@/config/constants";

interface Window {
  start: number;
  count: number;
}

interface LimitGlobals {
  __rateWindows?: Map<string, Window>;
}

const globals = globalThis as unknown as LimitGlobals;
const WINDOW_MS = 60_000;

export function checkRateLimit(key: string, limit = API_RATE_LIMIT_PER_MINUTE, now = Date.now()) {
  const windows = (globals.__rateWindows ??= new Map());
  const current = windows.get(key);

  if (!current || now - current.start >= WINDOW_MS) {
    windows.set(key, { start: now, count: 1 });
    if (windows.size > 5000) {
      for (const [k, w] of windows) if (now - w.start >= WINDOW_MS) windows.delete(k);
    }
    return { allowed: true, retryAfterSeconds: 0 };
  }

  current.count += 1;
  if (current.count > limit) {
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((current.start + WINDOW_MS - now) / 1000)) };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}
