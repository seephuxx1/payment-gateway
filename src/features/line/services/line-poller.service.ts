import {
  LINE_AUTH_ERROR_INTERVAL_MS,
  LINE_DEFAULT_CHROME_VERSION,
  LINE_DEFAULT_GATEWAY_URL,
  LINE_DEFAULT_ORIGIN,
  LINE_DEFAULT_USER_AGENT,
  LINE_ERROR_INTERVAL_MS,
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
import type { LineConnectionState, LineMessage, LineSession } from "../models/line.model";
import { tokenExpiry } from "./line-curl-parser.service";
import { getLineSession, listConnectedReceivers, saveLineStatus, type ConnectionRef } from "./line-session.service";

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

async function pollConnection(ref: ConnectionRef, runtime: MerchantRuntime): Promise<number> {
  const { receiverId, merchantId } = ref;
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
    const messages = (await fetchMessages(session))
      .filter((message) => message.from === session.chatId)
      .sort((a, b) => Number(a.createdTime) - Number(b.createdTime));

    const [{ processBankEvent }, { messageToBankEvent }] = await Promise.all([
      import("@/features/bank-events/services/bank-event.service"),
      import("./line-flex.service"),
    ]);

    const { hasApprovedWithdrawals } = await import("@/features/withdrawals/services/withdrawal-lookup.service");
    let approvedWaiting: boolean | null = null;

    for (const message of messages) {
      if (runtime.seen.has(message.id) || Number(message.createdTime) < Date.now() - LINE_LOOKBACK_MS) continue;
      const event = messageToBankEvent(message);
      const isDeposit = Boolean(event?.text.includes(DEPOSIT_LABEL));
      const isWithdrawal = Boolean(event?.text.includes(WITHDRAWAL_LABEL));
      if (!event || (!isDeposit && !isWithdrawal)) {
        runtime.seen.add(message.id);
        continue;
      }
      if (isWithdrawal) {
        approvedWaiting ??= await hasApprovedWithdrawals(merchantId);
        if (!approvedWaiting) continue;
      }

      const result = await processBankEvent(merchantId, receiverId, { eventId: `line-${message.id}`, ...event });
      runtime.seen.add(message.id);
      runtime.lastDepositAt = Date.now();
      console.log(`[line] merchant=${merchantId} receiver=${receiverId} "${event.text}" -> ${JSON.stringify(result)}`);
    }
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
          console.error(`[line] receiver=${ref.receiverId} poller error:`, error);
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
      console.error("[line] scheduler error:", error);
      Object.assign(info(), {
        lastError: error instanceof Error ? error.message : String(error),
        lastErrorAt: Date.now(),
      });
    }
    setTimeout(loop, LINE_SCHEDULER_TICK_MS).unref?.();
  };

  setTimeout(loop, 3_000).unref?.();
  console.log(`[line] poller started build=${LINE_POLLER_BUILD}`);
}
