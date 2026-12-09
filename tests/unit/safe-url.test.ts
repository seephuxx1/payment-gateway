import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import { checkWebhookUrl, isPrivateAddress } from "@/shared/security/safe-url";

const env = process.env as Record<string, string | undefined>;
let previous: string | undefined;
before(() => {
  previous = env.NODE_ENV;
  env.NODE_ENV = "production";
  delete env.WEBHOOK_ALLOW_PRIVATE;
});
after(() => {
  env.NODE_ENV = previous;
});

test("internal and special-purpose addresses are private", () => {
  for (const ip of [
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "224.0.0.1",
    "::1",
    "::",
    "fd12::1",
    "fe80::1",
    "::ffff:127.0.0.1",
    "198.18.0.1",
  ]) {
    assert.equal(isPrivateAddress(ip), true, ip);
  }
});

test("public addresses are not private", () => {
  for (const ip of [
    "8.8.8.8",
    "1.1.1.1",
    "172.15.0.1",
    "172.32.0.1",
    "203.0.113.5",
    "2606:4700:4700::1111",
    "::ffff:8.8.8.8",
  ]) {
    assert.equal(isPrivateAddress(ip), false, ip);
  }
});

test("production refuses internal hosts, credentials in the URL and non-http schemes", () => {
  for (const url of [
    "http://localhost:3000/x",
    "http://127.0.0.1/x",
    "http://[::1]/x",
    "http://169.254.169.254/latest/meta-data/",
    "http://10.0.0.5/x",
    "http://db.internal/x",
    "http://printer.local/x",
    "https://user:pw@example.com/",
    "ftp://example.com",
    "javascript:alert(1)",
    "not a url",
    `https://x.com/${"a".repeat(600)}`,
  ]) {
    assert.equal(checkWebhookUrl(url).ok, false, url);
  }
});

test("public https and http URLs are accepted and normalised", () => {
  const checked = checkWebhookUrl("https://shop.example.com/hook?x=1");
  assert.equal(checked.ok, true);
  assert.equal(checkWebhookUrl("http://203.0.113.9:8080/h").ok, true);
});

test("outside production private hosts are allowed so local development works", () => {
  env.NODE_ENV = "development";
  assert.equal(checkWebhookUrl("http://localhost:4000/hook").ok, true);
  env.NODE_ENV = "production";
});
