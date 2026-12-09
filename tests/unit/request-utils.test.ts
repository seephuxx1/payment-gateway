import assert from "node:assert/strict";
import test from "node:test";
import { parseId, readJsonBody } from "@/shared/utils/request";

test("parseId accepts only plain positive integers", () => {
  assert.equal(parseId("42"), 42);
  assert.equal(parseId(7), 7);
  for (const bad of [
    "abc",
    "1e3",
    "0x10",
    "0",
    "-1",
    "1.5",
    " 5",
    "",
    "99999999999999999999",
    null,
    undefined,
    {},
    [],
    1.5,
    Number.NaN,
  ]) {
    assert.equal(parseId(bad), null, String(bad));
  }
});

const post = (body: string, headers: Record<string, string> = {}) =>
  new Request("http://x/api", { method: "POST", body, headers });

test("readJsonBody returns objects and rejects everything else", async () => {
  assert.deepEqual(await readJsonBody(post('{"a":1}')), { ok: true, value: { a: 1 } });
  for (const bad of ["{oops", "[1,2]", "null", '"text"', "42", ""]) {
    const result = await readJsonBody(post(bad));
    assert.equal(result.ok, false, bad);
    if (!result.ok) assert.equal(result.error, "invalid_json");
  }
});

test("readJsonBody enforces the size limit", async () => {
  const big = JSON.stringify({ text: "x".repeat(40_000) });
  const result = await readJsonBody(post(big));
  assert.deepEqual(result.ok ? null : [result.status, result.error], [413, "payload_too_large"]);
  const declared = await readJsonBody(post("{}", { "content-length": "999999" }), 100);
  assert.equal(declared.ok, false);
});
