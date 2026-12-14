import type { PaymentFilters, PaymentMethodFilter, PaymentStatusFilter } from "../models/payment.model";

export const PAYMENT_PAGE_SIZE = 20;
export const PAYMENT_EXPORT_LIMIT = 5000;

const STATUSES: PaymentStatusFilter[] = ["all", "paid", "pending", "expired", "cancelled"];
const METHODS: PaymentMethodFilter[] = ["all", "amount", "sender", "direct", "slip"];
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const STATUS_OPTIONS: { value: PaymentStatusFilter; label: string }[] = [
  { value: "all", label: "ทุกสถานะ" },
  { value: "paid", label: "ชำระแล้ว" },
  { value: "pending", label: "รอชำระ" },
  { value: "expired", label: "หมดอายุ" },
  { value: "cancelled", label: "ยกเลิก" },
];

export const METHOD_OPTIONS: { value: PaymentMethodFilter; label: string }[] = [
  { value: "all", label: "ทุกวิธีจับคู่" },
  { value: "amount", label: "เศษสตางค์" },
  { value: "sender", label: "ตรวจผู้โอน" },
  { value: "direct", label: "โอนตรงจากบัญชีลูกค้า" },
  { value: "slip", label: "เติมจากสลิป (LINE)" },
];

type RawParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export function parsePaymentFilters(raw: RawParams): PaymentFilters {
  const status = first(raw.status) as PaymentStatusFilter;
  const method = first(raw.method) as PaymentMethodFilter;
  const from = first(raw.from);
  const to = first(raw.to);
  const page = Number(first(raw.page));

  return {
    q: first(raw.q).trim().slice(0, 80),
    status: STATUSES.includes(status) ? status : "all",
    method: METHODS.includes(method) ? method : "all",
    from: DATE_PATTERN.test(from) ? from : "",
    to: DATE_PATTERN.test(to) ? to : "",
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

export function filtersToQuery(filters: PaymentFilters, overrides: Partial<PaymentFilters> = {}): string {
  const merged = { ...filters, ...overrides };
  const params = new URLSearchParams();
  if (merged.q) params.set("q", merged.q);
  if (merged.status !== "all") params.set("status", merged.status);
  if (merged.method !== "all") params.set("method", merged.method);
  if (merged.from) params.set("from", merged.from);
  if (merged.to) params.set("to", merged.to);
  if (merged.page > 1) params.set("page", String(merged.page));
  const text = params.toString();
  return text ? `?${text}` : "";
}
