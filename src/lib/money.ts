// เงินทั้งหมดเก็บเป็นจำนวนเต็ม "สตางค์" เพื่อเลี่ยง floating point

/** "1,700.00" -> 170000 ; คืน null ถ้ารูปแบบไม่ถูกต้อง */
export function parseBahtToSatang(text: string): number | null {
  const m = /^(\d{1,3}(?:,\d{3})*|\d+)\.(\d{2})$/.exec(text.trim());
  if (!m) return null;
  return Number(m[1].replaceAll(",", "")) * 100 + Number(m[2]);
}

/** 10037 -> "100.37" (ไม่มีตัวคั่นหลักพัน ใช้ใน API) */
export function formatSatang(satang: number): string {
  const sign = satang < 0 ? "-" : "";
  const abs = Math.abs(satang);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** 123456 -> "1,234.56" (สำหรับแสดงบน UI) */
export function formatBaht(satang: number): string {
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(satang / 100);
}

/** ms -> "4 ธ.ค. 2569 14:12" (เวลาไทย) */
export function formatDateTime(ms: number): string {
  return new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(ms));
}
