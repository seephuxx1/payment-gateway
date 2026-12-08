export function computeFee(amountSatang: number, bps: number, fixedSatang: number): number {
  const fee = Math.round((amountSatang * bps) / 10_000) + fixedSatang;
  return Math.max(0, Math.min(fee, amountSatang));
}
