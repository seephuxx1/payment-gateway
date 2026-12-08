export const WEBHOOK_EVENTS = [
  { key: "deposit.paid", label: "ได้รับเงินฝาก", description: "เมื่อเงินเข้าและจับคู่กับรายการฝากสำเร็จ" },
  { key: "deposit.cancelled", label: "ยกเลิกรายการฝาก", description: "เมื่อรายการฝากถูกยกเลิก" },
  { key: "withdrawal.requested", label: "มีคำขอถอนใหม่", description: "เมื่อลูกค้าหรือ API ส่งคำขอถอนเครดิต" },
  { key: "withdrawal.paid", label: "โอนถอนสำเร็จ", description: "เมื่อการโอนเงินถอนให้ลูกค้าเสร็จสิ้น" },
  { key: "withdrawal.rejected", label: "ปฏิเสธคำขอถอน", description: "เมื่อคำขอถอนถูกปฏิเสธและคืนเครดิต" },
  { key: "customer.created", label: "ลูกค้าสมัครใหม่", description: "เมื่อมีผู้ใช้ใหม่ในร้าน" },
  { key: "balance.adjusted", label: "ปรับยอดเครดิต", description: "เมื่อทีมงานปรับเครดิตของลูกค้า" },
] as const;

export type WebhookEventName = (typeof WEBHOOK_EVENTS)[number]["key"] | "webhook.test";

export const ALL_WEBHOOK_EVENTS: string[] = WEBHOOK_EVENTS.map((event) => event.key);

export const DELIVERY_MAX_ATTEMPTS = 8;
export const DELIVERY_BATCH_SIZE = 20;
export const DELIVERY_CLAIM_MS = 60_000;
export const DELIVERY_INTERVAL_MS = 15_000;
export const DELIVERY_TIMEOUT_MS = 10_000;
export const DELIVERY_RESPONSE_LIMIT = 400;
