import assert from "node:assert/strict";
import test from "node:test";
import {
  base32Decode,
  base32Encode,
  generateRecoveryCodes,
  generateTotpSecret,
  otpauthUri,
  stepAt,
  totpAt,
  verifyTotp,
} from "@/shared/security/totp";

// RFC 6238 appendix B: secret "12345678901234567890", SHA-1.
const RFC_SECRET = base32Encode(Buffer.from("12345678901234567890"));

test("base32 round-trips and matches the RFC 4648 example", () => {
  assert.equal(base32Encode(Buffer.from("foobar")), "MZXW6YTBOI");
  assert.equal(base32Decode("MZXW6YTBOI").toString(), "foobar");
  const secret = generateTotpSecret();
  assert.match(secret, /^[A-Z2-7]{32}$/);
  assert.equal(base32Encode(base32Decode(secret)), secret);
  assert.throws(() => base32Decode("0189"));
});

test("codes match the RFC 6238 test vectors", () => {
  assert.equal(totpAt(RFC_SECRET, stepAt(59_000), 8), "94287082");
  assert.equal(totpAt(RFC_SECRET, stepAt(1_111_111_109_000), 8), "07081804");
  assert.equal(totpAt(RFC_SECRET, stepAt(1_234_567_890_000), 8), "89005924");
  assert.equal(totpAt(RFC_SECRET, stepAt(59_000)), "287082");
});

test("verifyTotp accepts the current step and one either side, once", () => {
  const now = 1_700_000_000_000;
  const step = stepAt(now);
  assert.equal(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, step), now), step);
  assert.equal(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, step - 1), now), step - 1);
  assert.equal(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, step + 1), now), step + 1);
  assert.equal(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, step - 2), now), null, "too old");
  assert.equal(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, step), now, step), null, "the same step cannot be used twice");
  assert.equal(verifyTotp(RFC_SECRET, "12345", now), null);
  assert.equal(verifyTotp(RFC_SECRET, "abcdef", now), null);
  assert.equal(
    verifyTotp(RFC_SECRET, ` ${totpAt(RFC_SECRET, step).slice(0, 3)} ${totpAt(RFC_SECRET, step).slice(3)} `, now),
    step,
  );
});

test("otpauth uri and recovery codes", () => {
  const uri = otpauthUri("ABC234", "owner@shop.test", "Payment Gateway");
  assert.match(uri, /^otpauth:\/\/totp\/Payment%20Gateway:owner%40shop\.test\?secret=ABC234&issuer=Payment%20Gateway/);
  const codes = generateRecoveryCodes();
  assert.equal(codes.length, 8);
  assert.equal(new Set(codes).size, 8);
  for (const code of codes) assert.match(code, /^[A-HJKMNP-Z2-9]{5}-[A-HJKMNP-Z2-9]{5}$/);
});
