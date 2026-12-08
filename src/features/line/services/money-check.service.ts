import { DAY_MS, LINE_EXPIRY_WARNING_DAYS } from "@/config/constants";
import { listReceivers } from "@/features/receivers/services/receiver.service";
import type { LineSession, LineStatus } from "../models/line.model";
import { tokenExpiry } from "./line-curl-parser.service";
import { listMerchantConnections } from "./line-session.service";
import { evaluatePollerHealth } from "./poller-health.service";

export type MoneyCheckTone = "green" | "amber" | "rose" | "slate";

type MoneyCheckKind =
  "not_connected" | "healthy" | "waiting" | "expiring" | "token_expired" | "silent" | "stale_build" | "error";

export interface MoneyCheck {
  kind: MoneyCheckKind;
  tone: MoneyCheckTone;
  label: string;
  detail: string;
  lastPollAt: number | null;
  lastDepositAt: number | null;
  tokenExpiresAt: number | null;
  daysLeft: number | null;
}

interface AccountMoneyCheck {
  receiverId: number;
  label: string;
  bank: string;
  accountNo: string;
  active: boolean;
  check: MoneyCheck;
}

export interface MerchantMoneyCheck extends MoneyCheck {
  accounts: AccountMoneyCheck[];
  connected: number;
  unconnected: number;
}

const SEVERITY: Record<MoneyCheckKind, number> = {
  token_expired: 6,
  stale_build: 5,
  silent: 4,
  error: 3,
  expiring: 2,
  waiting: 1,
  healthy: 0,
  not_connected: -1,
};

function evaluateConnection(session: LineSession | null, status: LineStatus | null, now = Date.now()): MoneyCheck {
  const tokenExpiresAt = session ? tokenExpiry(session.accessToken) : null;
  const daysLeft = tokenExpiresAt ? Math.floor((tokenExpiresAt - now) / DAY_MS) : null;
  const base = {
    lastPollAt: status?.lastPollAt || null,
    lastDepositAt: status?.lastDepositAt ?? null,
    tokenExpiresAt,
    daysLeft,
  };

  if (!status) {
    return {
      ...base,
      kind: "not_connected",
      tone: "slate",
      label: "ยังไม่เชื่อมต่อ Payment",
      detail: "วาง cURL ที่หน้าบัญชีรับเงินเพื่อให้ระบบตรวจเงินเข้าอัตโนมัติ",
    };
  }
  if (!session || status.state === "auth_error" || (tokenExpiresAt && tokenExpiresAt < now)) {
    return {
      ...base,
      kind: "token_expired",
      tone: "rose",
      label: "ต้องวาง cURL ใหม่",
      detail: status.message ?? "token การเชื่อมต่อหมดอายุ ระบบตรวจเงินเข้าไม่ได้",
    };
  }

  const health = evaluatePollerHealth(status, now);
  if (health.kind === "silent") {
    return {
      ...base,
      kind: "silent",
      tone: "amber",
      label: "ตัวตรวจไม่ตอบสนอง",
      detail: "ไม่มีการตรวจเงินเข้ามาสักพัก ตรวจว่าเซิร์ฟเวอร์รันอยู่และไม่ได้ปิดตัวอ่านเงินเข้า",
    };
  }
  if (health.kind === "stale_build") {
    return {
      ...base,
      kind: "stale_build",
      tone: "rose",
      label: "ตัวตรวจเป็นโค้ดรุ่นเก่า",
      detail: "รีสตาร์ตเซิร์ฟเวอร์เพื่อให้ตัวตรวจใช้โค้ดล่าสุด",
    };
  }
  if (health.kind === "waiting") {
    return { ...base, kind: "waiting", tone: "slate", label: "รอตรวจครั้งแรก", detail: "เพิ่งเชื่อมต่อ กำลังรอรอบตรวจแรก" };
  }
  if (status.state === "error") {
    return {
      ...base,
      kind: "error",
      tone: "amber",
      label: "ตรวจไม่สำเร็จชั่วคราว",
      detail: status.message ?? "เชื่อมต่อไม่ได้ ระบบจะลองใหม่เอง",
    };
  }
  if (daysLeft !== null && daysLeft < LINE_EXPIRY_WARNING_DAYS) {
    return {
      ...base,
      kind: "expiring",
      tone: "amber",
      label: "กำลังตรวจเงินเข้า · token ใกล้หมดอายุ",
      detail: `เหลืออีก ${daysLeft < 1 ? "ไม่ถึง 1" : daysLeft} วัน วาง cURL ใหม่ก่อนหมดอายุ`,
    };
  }
  return {
    ...base,
    kind: "healthy",
    tone: "green",
    label: "กำลังตรวจเงินเข้า",
    detail: "ระบบตรวจข้อความแจ้งเงินเข้าจากธนาคารทุก 5 วินาที",
  };
}

export async function getMoneyCheck(merchantId: number): Promise<MerchantMoneyCheck> {
  const [receivers, connections] = await Promise.all([listReceivers(merchantId), listMerchantConnections(merchantId)]);
  const byReceiver = new Map(connections.map((connection) => [connection.receiverId, connection]));
  const now = Date.now();

  const accounts: AccountMoneyCheck[] = receivers.map((receiver) => {
    const connection = byReceiver.get(receiver.id);
    return {
      receiverId: receiver.id,
      label: receiver.label,
      bank: receiver.bank,
      accountNo: receiver.accountNo,
      active: receiver.active,
      check: evaluateConnection(connection?.session ?? null, connection?.status ?? null, now),
    };
  });

  const watched = accounts.filter((account) => account.active && account.check.kind !== "not_connected");
  const connected = watched.length;
  const unconnected = accounts.filter((account) => account.active && account.check.kind === "not_connected").length;

  if (connected === 0) {
    return {
      ...evaluateConnection(null, null, now),
      detail:
        receivers.length === 0
          ? "เพิ่มบัญชีรับเงินแล้วเชื่อมต่อ Payment เพื่อให้ระบบตรวจเงินเข้าอัตโนมัติ"
          : "วาง cURL ที่หน้าบัญชีรับเงินเพื่อให้ระบบตรวจเงินเข้าอัตโนมัติ",
      accounts,
      connected,
      unconnected,
    };
  }

  const worst = watched.reduce((a, b) => (SEVERITY[b.check.kind] > SEVERITY[a.check.kind] ? b : a));
  const lastPoll = Math.max(...watched.map((account) => account.check.lastPollAt ?? 0));
  const lastDeposit = Math.max(...watched.map((account) => account.check.lastDepositAt ?? 0));
  const summary: MoneyCheck = { ...worst.check, lastPollAt: lastPoll || null, lastDepositAt: lastDeposit || null };
  if (watched.length > 1 && worst.check.kind !== "healthy") {
    summary.label = `${worst.check.label} (${worst.label})`;
  }
  if (unconnected > 0) summary.detail = `${summary.detail} · ยังไม่ได้เชื่อมต่ออีก ${unconnected} บัญชี`;
  return { ...summary, accounts, connected, unconnected };
}
