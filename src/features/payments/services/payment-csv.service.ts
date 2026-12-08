import {
  matchMethodLabel,
  referenceOf,
  STATUS_LABEL,
  displayStatus,
} from "@/features/deposits/constants/deposit-display";
import { formatSatang } from "@/shared/utils/money";
import type { PaymentListRow } from "../models/payment.model";

const HEADER = ["เลขที่รายการ", "ลูกค้า", "ชื่อผู้ใช้", "ยอด (บาท)", "สถานะ", "วิธีจับคู่", "เลขอ้างอิงของร้าน", "สร้างเมื่อ", "ชำระเมื่อ"];

function cell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

function stamp(ms: number | null): string {
  if (!ms) return "";
  return new Date(ms + 7 * 3_600_000).toISOString().replace("T", " ").slice(0, 19);
}

export function paymentsToCsv(rows: PaymentListRow[], now: number): string {
  const lines = rows.map((row) =>
    [
      referenceOf(row.id),
      `${row.first_name} ${row.last_name}`,
      row.username ?? "",
      formatSatang(row.amount_satang),
      STATUS_LABEL[displayStatus(row, now)],
      matchMethodLabel(row.match_key),
      row.external_ref ?? "",
      stamp(row.created_at),
      stamp(row.paid_at),
    ]
      .map(cell)
      .join(","),
  );
  return `﻿${[HEADER.map(cell).join(","), ...lines].join("\r\n")}\r\n`;
}
