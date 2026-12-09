import assert from "node:assert/strict";
import test from "node:test";
import { aliasToLearn, senderMatches } from "@/features/bank-events/services/sender-match.service";

const person = (firstName: string, lastName: string, extra: Record<string, unknown> = {}) => ({
  firstName,
  lastName,
  bank: "KBANK",
  accountNo: "1112223344",
  ...extra,
});
const sender = (name: string, bank: string | null, accountMask: string | null) => ({ name, bank, accountMask });

test("same script: title is ignored and the name must match", () => {
  assert.equal(
    senderMatches(person("Puridech", "Kaewsuriya"), sender("MR PURIDECH KAEWSURIYA", "KBNK", "X-3344")),
    true,
  );
  assert.equal(senderMatches(person("Puridech", "Kaewsuriya"), sender("SOMCHAI JAIDEE", "KBNK", "X-3344")), false);
});

test("the account tail and the bank must agree with the registered account", () => {
  const thai = person("ภูริเดช", "แก้วสุริยา");
  assert.equal(senderMatches(thai, sender("PURIDECH KAEWSURIYA", "KBNK", "X-3344")), true);
  assert.equal(senderMatches(thai, sender("PURIDECH KAEWSURIYA", "KBNK", "X-9999")), false);
  assert.equal(senderMatches(thai, sender("PURIDECH KAEWSURIYA", "SCB", "X-3344")), false);
});

test("Thai name vs Latin name: sound-alike is enough without a tail, a different person is not", () => {
  assert.equal(senderMatches(person("สมชาย", "ใจดี"), sender("SOMCHAI JAIDEE", "KBNK", null)), true);
  assert.equal(senderMatches(person("ธนากร", "ศรีสวัสดิ์"), sender("THANAKORN SRISAWAD", "KBNK", null)), true);
  assert.equal(senderMatches(person("สมหญิง", "รักดี"), sender("SOMCHAI JAIDEE", "KBNK", null)), false);
});

test("a nickname still matches when bank and a 4-digit tail agree", () => {
  assert.equal(senderMatches(person("ภูริเดช", "แก้วสุริยา"), sender("DECH KAEW", "KBNK", "X-3344")), true);
});

test("a learned alias is authoritative: another name with the same tail is refused", () => {
  const known = person("ภูริเดช", "แก้วสุริยา", { senderAlias: "PURIDECH KAEWSURIYA" });
  assert.equal(senderMatches(known, sender("MR PURIDECH KAEWSURIYA", "KBNK", "X-3344")), true);
  assert.equal(senderMatches(known, sender("SOMCHAI JAIDEE", "KBNK", "X-3344")), false);
});

test("aliasToLearn only offers a Latin spelling for a Thai-named customer without one", () => {
  const thai = person("ภูริเดช", "แก้วสุริยา");
  assert.equal(aliasToLearn(thai, "MR. PURIDECH KAEWSURIYA"), "PURIDECH KAEWSURIYA");
  assert.equal(aliasToLearn({ ...thai, senderAlias: "X Y" }, "PURIDECH KAEWSURIYA"), null);
  assert.equal(aliasToLearn(thai, "สมชาย ใจดี"), null);
  assert.equal(aliasToLearn(person("Puridech", "Kaewsuriya"), "PURIDECH KAEWSURIYA"), null);
});
