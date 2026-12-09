const DIGITS = ["ศูนย์", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"];
const PLACES = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน"];

function readBlock(block: string): string {
  let out = "";
  const length = block.length;
  for (let i = 0; i < length; i++) {
    const digit = Number(block[i]);
    const place = length - i - 1;
    if (digit === 0) continue;
    if (place === 1) out += digit === 1 ? "" : digit === 2 ? "ยี่" : DIGITS[digit];
    else if (place === 0 && digit === 1 && length > 1 && Number(block[i - 1]) !== 0) out += "เอ็ด";
    else out += DIGITS[digit];
    out += PLACES[place];
  }
  return out;
}

function readNumber(value: string): string {
  const trimmed = value.replace(/^0+(?=\d)/, "");
  if (trimmed === "0") return DIGITS[0];
  // Groups of six digits are joined with "ล้าน".
  const groups: string[] = [];
  for (let end = trimmed.length; end > 0; end -= 6) groups.unshift(trimmed.slice(Math.max(0, end - 6), end));
  return groups
    .map((group, index) =>
      Number(group) === 0
        ? ""
        : readBlock(group.replace(/^0+(?=\d)/, "")) + "ล้าน".repeat(groups.length - index - 1 > 0 ? 1 : 0),
    )
    .join("");
}

/** Amount in words the way Thai receipts print it, e.g. 1,234.50 → "หนึ่งพันสองร้อยสามสิบสี่บาทห้าสิบสตางค์". */
export function bahtText(satang: number): string {
  if (!Number.isFinite(satang) || satang < 0) return "";
  const whole = Math.floor(satang / 100);
  const cents = Math.round(satang % 100);
  const baht = `${readNumber(String(whole))}บาท`;
  return cents === 0 ? `${baht}ถ้วน` : `${baht}${readBlock(String(cents))}สตางค์`;
}
