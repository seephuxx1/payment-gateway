import {
  LINE_AUTH_ERROR_INTERVAL_MS,
  LINE_DEFAULT_CHROME_VERSION,
  LINE_DEFAULT_GATEWAY_URL,
  LINE_DEFAULT_ORIGIN,
  LINE_DEFAULT_USER_AGENT,
  LINE_ERROR_INTERVAL_MS,
  LINE_IDLE_INTERVAL_MS,
  LINE_LOOKBACK_MS,
  LINE_POLLER_BUILD,
  LINE_POLL_INTERVAL_MS,
  LINE_REQUEST_TIMEOUT_MS,
  LINE_STATUS_WRITE_MS,
} from "@/config/constants";
import { env } from "@/config/env";
import type { LineConnectionState, LineMessage, LineSession } from "../models/line.model";
import { tokenExpiry } from "./line-curl-parser.service";
import { getLineSession, saveLineStatus } from "./line-session.service";

const DEPOSIT_LABEL = "ฝาก/รับเงิน";

class LineAuthError extends Error {}

interface PollerGlobals {
  __linePoller?: boolean;
}

const globals = globalThis as unknown as PollerGlobals;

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
    throw new Error(`LINE ตอบกลับไม่ใช่ JSON (HTTP ${response.status})`);
  }
  if (response.status === 401 || response.status === 403 || (json.code !== undefined && json.code !== 0)) {
    throw new LineAuthError(`LINE ปฏิเสธ (HTTP ${response.status}, code ${json.code})`);
  }
  return Array.isArray(json.data) ? (json.data as LineMessage[]) : [];
}

export function startLinePoller(): void {
  if (globals.__linePoller || !env.linePollerEnabled || !env.hasDatabaseUrl) return;
  globals.__linePoller = true;

  const seen = new Set<string>();
  const startedAt = Date.now();
  let lastDepositAt: number | undefined;
  let lastWritten: { state: string; message?: string; at: number } | null = null;

  async function report(state: LineConnectionState, message?: string): Promise<void> {
    const now = Date.now();
    const changed = lastWritten?.state !== state || lastWritten?.message !== message;
    if (!changed && lastWritten && now - lastWritten.at < LINE_STATUS_WRITE_MS) return;
    lastWritten = { state, message, at: now };
    await saveLineStatus({ state, message, lastPollAt: now, lastDepositAt, startedAt, build: LINE_POLLER_BUILD }).catch(
      () => {},
    );
  }

  async function tick(): Promise<number> {
    const session = await getLineSession();
    if (!session) return LINE_IDLE_INTERVAL_MS;

    const expiry = tokenExpiry(session.accessToken);
    if (expiry && expiry < Date.now()) {
      await report("auth_error", "token หมดอายุแล้ว — วาง cURL ใหม่ในหน้าตั้งค่า");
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

      for (const message of messages) {
        if (seen.has(message.id) || Number(message.createdTime) < Date.now() - LINE_LOOKBACK_MS) continue;
        const event = messageToBankEvent(message);
        if (!event?.text.includes(DEPOSIT_LABEL)) {
          seen.add(message.id);
          console.log(`[line] ข้ามข้อความ ${message.id}: ${(message.contentMetadata?.ALT_TEXT ?? "").slice(0, 80)}`);
          continue;
        }

        const result = await processBankEvent({ eventId: `line-${message.id}`, ...event });
        seen.add(message.id);
        lastDepositAt = Date.now();
        console.log(`[line] "${event.text}" -> ${JSON.stringify(result)}`);
      }
      await report("ok");
      return LINE_POLL_INTERVAL_MS;
    } catch (error) {
      if (error instanceof LineAuthError) {
        await report("auth_error", `${error.message} — token/x-hmac อาจหมดอายุ ให้วาง cURL ใหม่`);
        return LINE_AUTH_ERROR_INTERVAL_MS;
      }
      await report("error", error instanceof Error ? error.message : String(error));
      return LINE_ERROR_INTERVAL_MS;
    }
  }

  const loop = async (): Promise<void> => {
    let wait = LINE_POLL_INTERVAL_MS;
    try {
      wait = await tick();
    } catch (error) {
      console.error("[line] poller error:", error);
      wait = LINE_ERROR_INTERVAL_MS;
    }
    setTimeout(loop, wait).unref?.();
  };

  setTimeout(loop, 3_000).unref?.();
  console.log(`[line] poller started build=${LINE_POLLER_BUILD}`);
}
