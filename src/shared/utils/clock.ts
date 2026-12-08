/** Wall-clock read, kept out of render bodies so request-time values are explicit. */
export function nowMs(): number {
  return Date.now();
}
