import assert from "node:assert/strict";
import test from "node:test";
import { bahtText } from "@/shared/utils/baht-text";

const cases: [number, string][] = [
  [0, "ศูนย์บาทถ้วน"],
  [100, "หนึ่งบาทถ้วน"],
  [1_100, "สิบเอ็ดบาทถ้วน"],
  [2_100, "ยี่สิบเอ็ดบาทถ้วน"],
  [10_000, "หนึ่งร้อยบาทถ้วน"],
  [123_400, "หนึ่งพันสองร้อยสามสิบสี่บาทถ้วน"],
  [150_050, "หนึ่งพันห้าร้อยบาทห้าสิบสตางค์"],
  [1, "ศูนย์บาทหนึ่งสตางค์"],
  [101, "หนึ่งบาทหนึ่งสตางค์"],
  [2_500_000, "สองหมื่นห้าพันบาทถ้วน"],
  [100_000_000, "หนึ่งล้านบาทถ้วน"],
  [100_100_000, "หนึ่งล้านหนึ่งพันบาทถ้วน"],
  [2_100_000_00, "สองล้านหนึ่งแสนบาทถ้วน"],
];

for (const [satang, words] of cases) {
  test(`bahtText(${satang})`, () => assert.equal(bahtText(satang), words));
}

test("invalid input gives an empty string", () => {
  assert.equal(bahtText(-1), "");
  assert.equal(bahtText(Number.NaN), "");
});
