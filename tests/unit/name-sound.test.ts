import assert from "node:assert/strict";
import test from "node:test";
import { latinSkeleton, soundsLike, thaiSkeleton } from "@/features/bank-events/services/name-sound";

test("skeletons agree for the same name in both scripts", () => {
  assert.equal(thaiSkeleton("ภูริเดช"), latinSkeleton("PURIDECH"));
  assert.equal(thaiSkeleton("แก้วสุริยา"), latinSkeleton("KAEWSURIYA"));
});

test("silent letters are ignored", () => {
  // ห before ญ is silent, ญ is dropped, ง is kept as N; ร with ทัณฑฆาต (์) is silent.
  assert.equal(thaiSkeleton("สมหญิง"), "SMN");
  assert.equal(thaiSkeleton("จันทร์"), "CNT");
});

test("soundsLike needs both first and last name to fit", () => {
  assert.equal(soundsLike("สมชาย", "ใจดี", "Somchai Jaidee"), true);
  assert.equal(soundsLike("สมชาย", "ใจดี", "Somchai Wongsa"), false);
  assert.equal(soundsLike("สมชาย", "ใจดี", "Somchai"), false);
});
