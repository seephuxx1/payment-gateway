import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import test, { after, before } from "node:test";
import { postJson } from "@/features/webhooks/services/http-post";

const env = process.env as Record<string, string | undefined>;
let server: http.Server;
let port: number;
let hits = 0;
const options = { timeoutMs: 600, maxResponseBytes: 1_600 };

before(async () => {
  server = http.createServer((request, response) => {
    hits += 1;
    request.resume();
    request.on("end", () => {
      if (request.url === "/redirect") {
        response.statusCode = 302;
        response.setHeader("location", "http://127.0.0.1:1/secret");
        return response.end();
      }
      if (request.url === "/big") return void response.end("x".repeat(2_000_000));
      if (request.url === "/slow") return void setTimeout(() => response.end("late"), 3_000).unref();
      response.end("hello");
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = (server.address() as AddressInfo).port;
});
after(() => server.close());

test("production refuses private targets before connecting, including IP literals", async () => {
  env.NODE_ENV = "production";
  delete env.WEBHOOK_ALLOW_PRIVATE;
  hits = 0;
  for (const host of ["localhost", "127.0.0.1", "[::1]"]) {
    await assert.rejects(postJson(`http://${host}:${port}/x`, {}, "{}", options), /blocked_private_address/, host);
  }
  assert.equal(hits, 0, "the internal server must never be contacted");
});

test("when private targets are allowed: POST works, redirects are not followed, big replies are capped, slow hosts time out", async () => {
  env.NODE_ENV = "production";
  env.WEBHOOK_ALLOW_PRIVATE = "true";
  hits = 0;
  const ok = await postJson(`http://localhost:${port}/x`, { "x-a": "1" }, '{"a":1}', options);
  assert.deepEqual([ok.status, ok.body], [200, "hello"]);
  const redirect = await postJson(`http://localhost:${port}/redirect`, {}, "{}", options);
  assert.equal(redirect.status, 302);
  assert.equal(hits, 2, "only the two requested URLs were hit, the redirect target was not");
  const big = await postJson(`http://localhost:${port}/big`, {}, "{}", options);
  assert.ok(big.body.length < 100_000, `reply was capped (${big.body.length} bytes)`);
  await assert.rejects(postJson(`http://localhost:${port}/slow`, {}, "{}", options), /timeout/);
  delete env.WEBHOOK_ALLOW_PRIVATE;
});
