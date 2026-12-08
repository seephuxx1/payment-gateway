import { LINE_POLLER_BUILD, LINE_POLLER_GRACE_MS, LINE_POLLER_SILENT_MS } from "@/config/constants";
import type { LineStatus } from "../models/line.model";

export type PollerHealth =
  | { kind: "ok" }
  | { kind: "waiting" }
  | { kind: "stale_build"; reportedBuild: string | null }
  | { kind: "silent"; silentForMs: number };

export function evaluatePollerHealth(status: LineStatus, now: number = Date.now()): PollerHealth {
  const updatedAt = status.updatedAt ?? 0;
  const reportedSinceSave = status.lastPollAt > 0 && status.lastPollAt >= updatedAt;

  if (!reportedSinceSave) {
    const waited = now - updatedAt;
    return waited < LINE_POLLER_GRACE_MS ? { kind: "waiting" } : { kind: "silent", silentForMs: waited };
  }

  const silentFor = now - status.lastPollAt;
  if (silentFor > LINE_POLLER_SILENT_MS) return { kind: "silent", silentForMs: silentFor };
  if (status.build !== LINE_POLLER_BUILD) return { kind: "stale_build", reportedBuild: status.build ?? null };
  return { kind: "ok" };
}
