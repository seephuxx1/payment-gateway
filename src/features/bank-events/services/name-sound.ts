/**
 * Compares a Thai name with the same name written in Latin letters (as banks print it) without a full
 * romanizer: both sides are reduced to a rough consonant "skeleton" and the skeletons are compared.
 * It is soft evidence only; the account tail and bank still decide.
 */

const THAI = /[฀-๿]/;

const THAI_CLASS: Record<string, string> = {
  ก: "K",
  ข: "K",
  ฃ: "K",
  ค: "K",
  ฅ: "K",
  ฆ: "K",
  จ: "C",
  ฉ: "C",
  ช: "C",
  ฌ: "C",
  ซ: "S",
  ศ: "S",
  ษ: "S",
  ส: "S",
  ด: "T",
  ฎ: "T",
  ต: "T",
  ฏ: "T",
  ถ: "T",
  ฐ: "T",
  ท: "T",
  ธ: "T",
  ฑ: "T",
  ฒ: "T",
  น: "N",
  ณ: "N",
  ง: "N",
  บ: "P",
  ป: "P",
  พ: "P",
  ภ: "P",
  ผ: "P",
  ฝ: "P",
  ฟ: "P",
  ม: "M",
  ร: "R",
  ล: "R",
  ฬ: "R",
  ว: "W",
  ห: "H",
  ฮ: "H",
};

/** Letters that make the leading ห silent (ห นำ). */
const SONORANTS = new Set(["ง", "ญ", "น", "ม", "ย", "ร", "ล", "ว"]);
const LATIN_DIGRAPHS: [RegExp, string][] = [
  [/ch/g, "C"],
  [/th/g, "T"],
  [/ph/g, "P"],
  [/kh/g, "K"],
  [/sh/g, "S"],
  [/ng/g, "N"],
];
const LATIN_CLASS: Record<string, string> = {
  k: "K",
  c: "K",
  q: "K",
  g: "K",
  j: "C",
  s: "S",
  z: "S",
  d: "T",
  t: "T",
  n: "N",
  b: "P",
  p: "P",
  f: "P",
  v: "P",
  m: "M",
  r: "R",
  l: "R",
  w: "W",
  h: "H",
};

export function hasThai(value: string): boolean {
  return THAI.test(value);
}

export function thaiSkeleton(value: string): string {
  // A consonant followed by ์ is silent (ทัณฑฆาต): drop both.
  const text = value.replace(/.์/g, "").replace(/[^฀-๿]/g, "");
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "ห" && SONORANTS.has(text[i + 1] ?? "")) continue;
    out += THAI_CLASS[ch] ?? "";
  }
  return out;
}

export function latinSkeleton(value: string): string {
  let text = value.toLowerCase().replace(/[^a-z]/g, "");
  for (const [pattern, code] of LATIN_DIGRAPHS) text = text.replace(pattern, code + "\0");
  let out = "";
  for (const ch of text) {
    if (ch === "\0") continue;
    out += /[A-Z]/.test(ch) ? ch : (LATIN_CLASS[ch] ?? "");
  }
  return out;
}

function similarity(a: string, b: string): number {
  if (!a || !b) return 0;
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const current = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = current;
    }
  }
  return 1 - row[b.length] / Math.max(a.length, b.length);
}

const PART_THRESHOLD = 0.6;
const MIN_SKELETON = 2;

/** True when a Thai first/last name and a Latin full name probably describe the same person. */
export function soundsLike(thaiFirst: string, thaiLast: string, latinFull: string): boolean {
  const parts = latinFull
    .trim()
    .replace(/^(mr\.?|mrs\.?|miss|ms\.?)\s+/i, "")
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length < 2) return false;
  const first = thaiSkeleton(thaiFirst);
  const last = thaiSkeleton(thaiLast);
  const latinFirst = latinSkeleton(parts[0]);
  const latinLast = latinSkeleton(parts.slice(1).join(""));
  if (first.length < MIN_SKELETON || last.length < MIN_SKELETON) return false;
  return similarity(first, latinFirst) >= PART_THRESHOLD && similarity(last, latinLast) >= PART_THRESHOLD;
}
