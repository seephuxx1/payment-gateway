import assert from "node:assert/strict";
import test from "node:test";
import { computeFee } from "@/shared/utils/fee";
import { formatBaht, formatSatang, parseBahtToSatang } from "@/shared/utils/money";

test("computeFee adds the percentage and the fixed part, never exceeds the amount, never negative", () => {
  assert.equal(computeFee(100_000, 150, 0), 1_500);
  assert.equal(computeFee(100_000, 100, 500), 1_500);
  assert.equal(computeFee(1_000, 0, 5_000), 1_000);
  assert.equal(computeFee(1_000, 0, 0), 0);
  assert.equal(computeFee(0, 500, 0), 0);
});

test("money formatting keeps two decimals and thousands separators", () => {
  assert.equal(formatSatang(10_037), "100.37");
  assert.equal(formatSatang(5), "0.05");
  assert.equal(formatBaht(123_456_789), "1,234,567.89");
});

test("parseBahtToSatang reads amounts written with exactly two decimals and rejects the rest", () => {
  assert.equal(parseBahtToSatang("100.00"), 10_000);
  assert.equal(parseBahtToSatang("1,234.50"), 123_450);
  assert.equal(parseBahtToSatang(" 0.05 "), 5);
  for (const bad of ["", "abc", "-5.00", "1.234", "100", "1e3", "1,23.45"])
    assert.equal(parseBahtToSatang(bad), null, bad);
});
