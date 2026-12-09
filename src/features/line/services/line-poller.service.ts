import {
  LINE_AUTH_ERROR_INTERVAL_MS,
  LINE_DEFAULT_CHROME_VERSION,
  LINE_DEFAULT_GATEWAY_URL,
  LINE_DEFAULT_ORIGIN,
  LINE_DEFAULT_USER_AGENT,
  LINE_ERROR_INTERVAL_MS,
  LINE_CATCH_UP_MAX_MS,
  LINE_LOOKBACK_MS,
  LINE_MAX_CONCURRENCY,
  LINE_SCHEDULER_TICK_MS,
  LINE_START_JITTER_MS,
  LINE_POLLER_BUILD,
  LINE_POLL_INTERVAL_MS,
  LINE_REQUEST_TIMEOUT_MS,
  LINE_STATUS_WRITE_MS,
} from "@/config/constants";
import { env } from "@/config/env";
import { logger } from "@/shared/logging/logger";
import type { LineConnectionState, LineMessage, LineSession } from "../models/line.model";
import { tokenExpiry } from "./line-curl-parser.service";
import {
  advanceProcessedUntil,
  getLineSession,
  getProcessedUntil,
  listConnectedReceivers,
  saveLineStatus,
  type ConnectionRef,
} from "./line-session.service";

const DEPOSIT_LABEL = "ฝาก/รับเงิน";
const WITHDRAWAL_LABEL = "ถอน/โอนเงิน";

class LineAuthError extends Error {}

interface MerchantRuntime {
  seen: Set<string>;
  startedAt: number;
  nextAt: number;
  lastDepositAt?: number;
  lastWritten: { state: string; message?: string; at: number } | null;
  running: boolean;
  caughtUp?: boolean;
}

export interface PollerInfo {
  startedAt: number | null;
  tickAt: number | null;
  lastError: string | null;
  lastErrorAt: number | null;
  disabledReason: string | null;
}

interface PollerGlobals {
  __pollerInfo?: PollerInfo;
  __linePoller?: boolean;
  __lineRuntimes?: Map<number, MerchantRuntime>;
}

const globals = globalThis as unknown as PollerGlobals;

function info(): PollerInfo {
  globals.__pollerInfo ??= { startedAt: null, tickAt: null, lastError: null, lastErrorAt: null, disabledReason: null };
  return globals.__pollerInfo;
}

/** What this server process knows about its own poller, for the diagnostics shown to admins. */
export function getPollerInfo(): PollerInfo {
  return { ...info() };
}

async function fetchMessages(session: LineSession): Promise<LineMessage[]> {
  const response = await fetch(env.lineGatewayUrl ?? LINE_DEFAULT_GATEWAY_URL, {
    method: "POST",
    headers: {
      accept: "application/json, text/plain, */*",
      "accept-language": "en-US",
      "content-type": "application/json",
      cookie: `lct=${session.lct}`,
      origin: session.origin ?? LINE_DEFAULT_ORIGIN,
      "user-agent": session.userAgent ?? LINE_DEFAULT_USER_AGENT,
      "x-hmac": session.hmac,
      "x-lal": "en_US",
      "x-line-access": session.accessToken,
      "x-line-chrome-version": session.chromeVersion ?? LINE_DEFAULT_CHROME_VERSION,
    },
    body: session.body,
    signal: AbortSignal.timeout(LINE_REQUEST_TIMEOUT_MS),
  });

  const text = await response.text();
  let json: { code?: number; message?: string; data?: unknown };
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`ต้นทางตอบกลับไม่ใช่ JSON (HTTP ${response.status})`);
  }
  if (response.status === 401 || response.status === 403 || (json.code !== undefined && json.code !== 0)) {
    throw new LineAuthError(`ต้นทางปฏิเสธ (HTTP ${response.status}, code ${json.code})`);
  }
  return Array.isArray(json.data) ? (json.data as LineMessage[]) : [];
}

function runtimes(): Map<number, MerchantRuntime> {
  globals.__lineRuntimes ??= new Map();
  return globals.__lineRuntimes;
}

function runtimeFor(merchantId: number): MerchantRuntime {
  const map = runtimes();
  let runtime = map.get(merchantId);
  if (!runtime) {
    const now = Date.now();
    runtime = {
      seen: new Set(),
      startedAt: now,
      nextAt: now + Math.floor(Math.random() * LINE_START_JITTER_MS),
      lastWritten: null,
      running: false,
    };
    map.set(merchantId, runtime);
  }
  return runtime;
}

async function report(
  receiverId: number,
  runtime: MerchantRuntime,
  state: LineConnectionState,
  message?: string,
): Promise<void> {
  const now = Date.now();
  const last = runtime.lastWritten;
  const changed = last?.state !== state || last?.message !== message;
  if (!changed && last && now - last.at < LINE_STATUS_WRITE_MS) return;
  runtime.lastWritten = { state, message, at: now };
  await saveLineStatus(receiverId, {
    state,
    message,
    lastPollAt: now,
    lastDepositAt: runtime.lastDepositAt,
    startedAt: runtime.startedAt,
    build: LINE_POLLER_BUILD,
  }).catch(() => {});
}

async function fetchChatMessages(session: LineSession): Promise<LineMessage[]> {
  return (await fetchMessages(session))
    .filter((message) => message.from === session.chatId)
    .sort((a, b) => Number(a.createdTime) - Number(b.createdTime));
}

export interface IngestSummary {
  scanned: number;
  /** Messages that moved money or settled a withdrawal just now. */
  handled: number;
  credited: number;
  alreadyRecorded: number;
  needsReview: number;
}

/**
 * Feeds bank messages through the same matching as live events. Safe to run any number of times over the same
 * messages: each one has a stable event id, so nothing is credited twice.
 */
async function ingestMessages(
  ref: ConnectionRef,
  messages: LineMessage[],
  options: { sinceMs: number; seen?: Set<string> },
): Promise<IngestSummary> {
  const [{ processBankEvent }, { messageToBankEvent }, { hasApprovedWithdrawals }] = await Promise.all([
    import("@/features/bank-events/services/bank-event.service"),
    import("./line-flex.service"),
    import("@/features/withdrawals/services/withdrawal-lookup.service"),
  ]);
  const summary: IngestSummary = { scanned: 0, handled: 0, credited: 0, alreadyRecorded: 0, needsReview: 0 };
  let approvedWaiting: boolean | null = null;

  for (const message of messages) {
    const createdAt = Number(message.createdTime);
    if (options.seen?.has(message.id) || !(createdAt >= options.sinceMs)) continue;
    const event = messageToBankEvent(message);
    const isDeposit = Boolean(event?.text.includes(DEPOSIT_LABEL));
    const isWithdrawal = Boolean(event?.text.includes(WITHDRAWAL_LABEL));
    if (!event || (!isDeposit && !isWithdrawal)) {
      options.seen?.add(message.id);
      continue;
    }
    if (isWithdrawal) {
      approvedWaiting ??= await hasApprovedWithdrawals(ref.merchantId);
      if (!approvedWaiting) continue;
    }

    summary.scanned += 1;
    const result = await processBankEvent(ref.merchantId, ref.receiverId, {
      eventId: `line-${message.id}`,
      occurredAt: createdAt,
      ...event,
    });
    options.seen?.add(message.id);
    if (result.result === "matched" || result.result === "withdrawal_paid") {
      summary.handled += 1;
      if (result.result === "matched") summary.credited += 1;
    } else if (result.result === "duplicate") summary.alreadyRecorded += 1;
    else if (result.result === "unmatched") summary.needsReview += 1;
    logger.info("line", "bank message handled", {
      merchantId: ref.merchantId,
      receiverId: ref.receiverId,
      result: result.result,
    });
  }
  return summary;
}

/** Re-reads the last few hours of the bank chat. Used by the "check again" button after an outage. */
export async function rescanReceiver(
  ref: ConnectionRef,
  hours: number,
): Promise<{ ok: true; summary: IngestSummary } | { ok: false; error: string }> {
  const session = await getLineSession(ref.receiverId);
  if (!session) return { ok: false, error: "ยังไม่ได้เชื่อมต่อ หรือถอดรหัส session ไม่ได้ — วาง cURL ใหม่" };
  const expiry = tokenExpiry(session.accessToken);
  if (expiry && expiry < Date.now()) return { ok: false, error: "token หมดอายุแล้ว — วาง cURL ใหม่" };
  try {
    const messages = await fetchChatMessages(session);
    const summary = await ingestMessages(ref, messages, { sinceMs: Date.now() - hours * 3_600_000 });
    return { ok: true, summary };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

async function pollConnection(ref: ConnectionRef, runtime: MerchantRuntime): Promise<number> {
  const { receiverId } = ref;
  const session = await getLineSession(receiverId);
  if (!session) {
    await report(receiverId, runtime, "auth_error", "ถอดรหัส session ไม่ได้ — วาง cURL ใหม่ในหน้าตั้งค่า");
    return LINE_AUTH_ERROR_INTERVAL_MS;
  }

  const expiry = tokenExpiry(session.accessToken);
  if (expiry && expiry < Date.now()) {
    await report(receiverId, runtime, "auth_error", "token หมดอายุแล้ว — วาง cURL ใหม่ในหน้าตั้งค่า");
    return LINE_AUTH_ERROR_INTERVAL_MS;
  }

  try {
    const messages = await fetchChatMessages(session);
    // After a restart the first pass resumes from the newest message handled before (not a fixed window), so a
    // server outage is caught up exactly, and messages from before this connection began are never touched.
    const now = Date.now();
    const sinceMs = runtime.caughtUp
      ? now - LINE_LOOKBACK_MS
      : Math.max((await getProcessedUntil(receiverId)) + 1, now - LINE_CATCH_UP_MAX_MS);
    const summary = await ingestMessages(ref, messages, { sinceMs, seen: runtime.seen });
    const newest = messages.reduce((max, message) => Math.max(max, Number(message.createdTime) || 0), 0);
    if (newest > 0 && newest <= now + 120_000) await advanceProcessedUntil(receiverId, newest);
    if (summary.handled + summary.needsReview > 0) runtime.lastDepositAt = Date.now();
    runtime.caughtUp = true;
    await report(receiverId, runtime, "ok");
    return LINE_POLL_INTERVAL_MS;
  } catch (error) {
    if (error instanceof LineAuthError) {
      await report(receiverId, runtime, "auth_error", `${error.message} — token/x-hmac อาจหมดอายุ ให้วาง cURL ใหม่`);
      return LINE_AUTH_ERROR_INTERVAL_MS;
    }
    await report(receiverId, runtime, "error", error instanceof Error ? error.message : String(error));
    return LINE_ERROR_INTERVAL_MS;
  }
}

async function runDue(): Promise<void> {
  const refs = await listConnectedReceivers();
  const ids = new Set(refs.map((ref) => ref.receiverId));
  const map = runtimes();
  for (const id of [...map.keys()]) if (!ids.has(id)) map.delete(id);

  const now = Date.now();
  const due = refs.filter((ref) => {
    const runtime = runtimeFor(ref.receiverId);
    return !runtime.running && runtime.nextAt <= now;
  });

  for (let i = 0; i < due.length; i += LINE_MAX_CONCURRENCY) {
    await Promise.all(
      due.slice(i, i + LINE_MAX_CONCURRENCY).map(async (ref) => {
        const runtime = runtimeFor(ref.receiverId);
        runtime.running = true;
        try {
          runtime.nextAt = Date.now() + (await pollConnection(ref, runtime));
        } catch (error) {
          logger.error("line", "poll failed", error, { receiverId: ref.receiverId });
          Object.assign(info(), {
            lastError: error instanceof Error ? error.message : String(error),
            lastErrorAt: Date.now(),
          });
          runtime.nextAt = Date.now() + LINE_ERROR_INTERVAL_MS;
        } finally {
          runtime.running = false;
        }
      }),
    );
  }
}

export function startLinePoller(): void {
  if (globals.__linePoller) return;
  if (!env.linePollerEnabled || !env.hasDatabaseUrl) {
    info().disabledReason = !env.linePollerEnabled ? "ปิดไว้ด้วยการตั้งค่าเซิร์ฟเวอร์ (LINE_POLLER=off)" : "ไม่มี DATABASE_URL";
    return;
  }
  globals.__linePoller = true;
  info().startedAt = Date.now();

  const loop = async (): Promise<void> => {
    try {
      info().tickAt = Date.now();
      await runDue();
    } catch (error) {
      logger.error("line", "scheduler error", error);
      Object.assign(info(), {
        lastError: error instanceof Error ? error.message : String(error),
        lastErrorAt: Date.now(),
      });
    }
    setTimeout(loop, LINE_SCHEDULER_TICK_MS).unref?.();
  };

  setTimeout(loop, 3_000).unref?.();
  logger.info("line", "poller started", { build: LINE_POLLER_BUILD });
}
