import { isIP } from "node:net";

/** Strips brackets, ports and zone ids, folds IPv4-mapped IPv6 into IPv4, lower-cases. Null when it is not an address. */
export function normalizeIp(value: string): string | null {
  let text = value.trim().toLowerCase();
  if (text.startsWith("[")) text = text.slice(1, text.indexOf("]") === -1 ? undefined : text.indexOf("]"));
  else if (/^\d+\.\d+\.\d+\.\d+:\d+$/.test(text)) text = text.slice(0, text.lastIndexOf(":"));
  text = text.replace(/%.*$/, "");
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(text);
  if (mapped) text = mapped[1];
  return isIP(text) ? text : null;
}

/**
 * The address the request really came from. `hops` is how many reverse proxies sit in front of the app (each appends the
 * address it saw to X-Forwarded-For), so the client is the entry that many places from the right; anything a caller put
 * further left is ignored because it can be forged.
 */
export function clientIp(headers: Headers, hops = proxyHops()): string | null {
  const list = (headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (list.length === 0) return null;
  const index = Math.max(0, list.length - Math.max(1, hops));
  return normalizeIp(list[index]);
}

export function proxyHops(): number {
  const raw = Number(process.env.TRUSTED_PROXY_HOPS ?? "1");
  return Number.isInteger(raw) && raw >= 0 && raw <= 5 ? raw : 1;
}

function parseV4(text: string): bigint | null {
  const parts = text.split(".");
  if (parts.length !== 4) return null;
  let value = 0n;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part) || Number(part) > 255) return null;
    value = (value << 8n) | BigInt(Number(part));
  }
  return value;
}

function parseV6(text: string): bigint | null {
  let head = text;
  let tail = "";
  const compress = text.indexOf("::");
  if (compress !== -1) {
    head = text.slice(0, compress);
    tail = text.slice(compress + 2);
  }
  const groups = (part: string): number[] | null => {
    if (part === "") return [];
    const out: number[] = [];
    const pieces = part.split(":");
    for (const [index, piece] of pieces.entries()) {
      if (piece.includes(".") && index === pieces.length - 1) {
        const v4 = parseV4(piece);
        if (v4 === null) return null;
        out.push(Number(v4 >> 16n), Number(v4 & 0xffffn));
      } else if (/^[0-9a-f]{1,4}$/.test(piece)) out.push(parseInt(piece, 16));
      else return null;
    }
    return out;
  };
  const left = groups(head);
  const right = groups(tail);
  if (!left || !right) return null;
  const missing = 8 - left.length - right.length;
  if ((compress === -1 && missing !== 0) || missing < 0 || (compress !== -1 && missing < 1)) return null;
  return [...left, ...Array(compress === -1 ? 0 : missing).fill(0), ...right].reduce<bigint>(
    (acc, group) => (acc << 16n) | BigInt(group),
    0n,
  );
}

function toNumber(ip: string): { version: 4 | 6; value: bigint } | null {
  const version = isIP(ip);
  if (version === 4) {
    const value = parseV4(ip);
    return value === null ? null : { version: 4, value };
  }
  if (version === 6) {
    const value = parseV6(ip);
    return value === null ? null : { version: 6, value };
  }
  return null;
}

const MIN_PREFIX = { 4: 16, 6: 32 } as const;
export const MAX_IP_RULES = 10;

export type IpRulesResult = { ok: true; rules: string[] } | { ok: false; error: string };

/**
 * Reads allowed addresses typed one per line or separated by commas/spaces: single IPv4/IPv6 addresses or CIDR ranges.
 * Ranges so wide that they would allow almost anyone (/0 to /15 for IPv4, below /32 for IPv6) are refused.
 */
export function parseIpRules(text: string): IpRulesResult {
  const items = [...new Set(text.split(/[\s,;]+/).filter(Boolean))];
  if (items.length > MAX_IP_RULES) return { ok: false, error: `ใส่ไอพีได้ไม่เกิน ${MAX_IP_RULES} รายการ` };
  const rules: string[] = [];
  for (const item of items) {
    const [addressText, prefixText, ...extra] = item.split("/");
    const address = normalizeIp(addressText);
    if (!address || extra.length > 0 || (prefixText !== undefined && !/^\d{1,3}$/.test(prefixText))) {
      return { ok: false, error: `“${item}” ไม่ใช่ที่อยู่ไอพีที่ถูกต้อง (ตัวอย่าง 203.0.113.10 หรือ 203.0.113.0/24)` };
    }
    const version = isIP(address) as 4 | 6;
    if (prefixText === undefined) {
      rules.push(address);
      continue;
    }
    const prefix = Number(prefixText);
    if (prefix > (version === 4 ? 32 : 128)) return { ok: false, error: `“${item}” ช่วงไอพีไม่ถูกต้อง` };
    if (prefix < MIN_PREFIX[version]) {
      return { ok: false, error: `“${item}” กว้างเกินไป ระบุช่วงไอพีให้แคบลง (ไม่เกิน /${MIN_PREFIX[version]})` };
    }
    rules.push(`${address}/${prefix}`);
  }
  return { ok: true, rules };
}

/** Whether `ip` is one of the single addresses or inside one of the ranges. An unknown address is never allowed. */
export function ipAllowed(ip: string | null, rules: readonly string[]): boolean {
  const normalized = ip ? normalizeIp(ip) : null;
  const target = normalized ? toNumber(normalized) : null;
  if (!target) return false;
  const bits = target.version === 4 ? 32n : 128n;
  return rules.some((rule) => {
    const [addressText, prefixText] = rule.split("/");
    const address = toNumber(addressText);
    if (!address || address.version !== target.version) return false;
    const prefix = prefixText === undefined ? bits : BigInt(prefixText);
    const shift = bits - prefix;
    return address.value >> shift === target.value >> shift;
  });
}
