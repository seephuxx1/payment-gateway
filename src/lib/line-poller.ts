import { messageToBankText, type LineMessage } from "./line-flex";
import {
  getLineSession,
  getLineStatus,
  saveLineStatus,
  tokenExpiry,
  type LineSession,
  type LineStatus,
} from "./line-session";
import { processBankEvent } from "./services";

// อ่านข้อความ "เงินเข้า" ของธนาคารจาก LINE (API ภายในของ LINE Chrome extension) ทุก 5 วินาที
// แล้วส่งเข้า processBankEvent ตรงๆ (ไม่ต้องผ่าน webhook) — session วางได้ที่หน้า /admin/settings
// ⚠ ไม่ใช่ API ทางการ: token หมดอายุประมาณทุก 7 วัน ต้องวาง cURL ใหม่

const LINE_URL =
  process.env.LINE_GATEWAY_URL ??
  "https://line-chrome-gw.line-apps.com/api/talk/thrift/Talk/TalkService/getRecentMessagesV2";
const POLL_MS = 5_000;
const IDLE_MS = 10_000;
/** ย้อนดูข้อความย้อนหลังเผื่อเซิร์ฟเวอร์ดับ (ระบบกันซ้ำด้วย eventId อยู่แล้ว) */
const LOOKBACK_MS = 30 * 60_000;
const STATUS_WRITE_MS = 30_000;

class LineAuthError extends Error {}

const g = globalThis as unknown as { __linePoller?: boolean };

async function fetchMessages(s: LineSession): Promise<LineMessage[]> {
  const res = await fetch(LINE_URL, {
    method: "POST",
    headers: {
      accept: "application/json, text/plain, */*",
      "accept-language": "en-US",
      "content-type": "application/json",
      cookie: `lct=${s.lct}`,
      origin: s.origin ?? "chrome-extension://ophjlpahpchlmihnnnihgmmeilfjmjjc",
      "user-agent":
        s.userAgent ??
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36",
      "x-hmac": s.hmac,
      "x-lal": "en_US",
      "x-line-access": s.accessToken,
      "x-line-chrome-version": s.chromeVersion ?? "3.7.2",
    },
    body: s.body,
    signal: AbortSignal.timeout(15_000),
  });

  const text = await res.text();
  let json: { code?: number; message?: string; data?: unknown };
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`LINE ตอบกลับไม่ใช่ JSON (HTTP ${res.status})`);
  }
  if (res.status === 401 || res.status === 403 || (json.code !== undefined && json.code !== 0)) {
    throw new LineAuthError(`LINE ปฏิเสธ (HTTP ${res.status}, code ${json.code})`);
  }
  return Array.isArray(json.data) ? (json.data as LineMessage[]) : [];
}

export function startLinePoller(): void {
  if (g.__linePoller || process.env.LINE_POLLER === "off" || !process.env.DATABASE_URL) return;
  g.__linePoller = true;

  const seen = new Set<string>();
  let lastDepositAt: number | undefined;
  let lastWritten: { state: string; message?: string; at: number } | null = null;

  async function report(state: LineStatus["state"], message?: string) {
    const now = Date.now();
    const changed = lastWritten?.state !== state || lastWritten?.message !== message;
    if (!changed && lastWritten && now - lastWritten.at < STATUS_WRITE_MS) return;
    lastWritten = { state, message, at: now };
    await saveLineStatus({
      state,
      message,
      lastPollAt: now,
      lastDepositAt,
    }).catch(() => {});
  }

  async function tick(): Promise<number> {
    const session = await getLineSession();
    if (!session) return IDLE_MS;

    const exp = tokenExpiry(session.accessToken);
    if (exp && exp < Date.now()) {
      await report("auth_error", "token หมดอายุแล้ว — วาง cURL ใหม่ในหน้าตั้งค่า");
      return 30_000;
    }

    try {
      const messages = (await fetchMessages(session))
        .filter((m) => m.from === session.chatId)
        .sort((a, b) => Number(a.createdTime) - Number(b.createdTime));

      for (const m of messages) {
        if (seen.has(m.id) || Number(m.createdTime) < Date.now() - LOOKBACK_MS) continue;
        const text = messageToBankText(m);
        // ส่งเฉพาะเงินเข้า (รายการโอน/ถอนไม่เกี่ยวกับการเติมเงิน)
        if (!text?.includes("ฝาก/รับเงิน")) continue;

        const result = await processBankEvent({
          eventId: `line-${m.id}`,
          text,
        });
        seen.add(m.id);
        lastDepositAt = Date.now();
        console.log(`[line] "${text}" -> ${JSON.stringify(result)}`);
      }
      await report("ok");
      return POLL_MS;
    } catch (err) {
      if (err instanceof LineAuthError) {
        await report("auth_error", `${err.message} — token/x-hmac อาจหมดอายุ ให้วาง cURL ใหม่`);
        return 30_000;
      }
      await report("error", err instanceof Error ? err.message : String(err));
      return 15_000;
    }
  }

  const loop = async () => {
    let wait = POLL_MS;
    try {
      wait = await tick();
    } catch (err) {
      console.error("[line] poller error:", err);
      wait = 15_000;
    }
    setTimeout(loop, wait).unref?.();
  };
  setTimeout(loop, 3_000).unref?.();
  console.log("[line] poller started");
}

export { getLineStatus };
