import assert from "node:assert/strict";
import test from "node:test";
import { clientIp, ipAllowed, normalizeIp, parseIpRules } from "@/shared/security/client-ip";

const headers = (xff: string) => new Headers({ "x-forwarded-for": xff });

test("normalizeIp cleans ports, brackets, mapped addresses and refuses junk", () => {
  assert.equal(normalizeIp("203.0.113.10:5432"), "203.0.113.10");
  assert.equal(normalizeIp("[2001:DB8::1]:443"), "2001:db8::1");
  assert.equal(normalizeIp("::ffff:203.0.113.10"), "203.0.113.10");
  assert.equal(normalizeIp("fe80::1%en0"), "fe80::1");
  assert.equal(normalizeIp("not an ip"), null);
  assert.equal(normalizeIp("999.1.1.1"), null);
});

test("clientIp trusts only as many proxies as configured", () => {
  assert.equal(clientIp(headers("203.0.113.10"), 1), "203.0.113.10");
  assert.equal(clientIp(headers("6.6.6.6, 203.0.113.10"), 1), "203.0.113.10", "a forged left entry is ignored");
  assert.equal(clientIp(headers("6.6.6.6, 203.0.113.10, 10.0.0.2"), 2), "203.0.113.10");
  assert.equal(clientIp(headers("203.0.113.10"), 3), "203.0.113.10", "never reaches past the start");
  assert.equal(clientIp(new Headers(), 1), null);
});

test("parseIpRules accepts addresses and ranges, refuses wide or broken ones", () => {
  const ok = parseIpRules("203.0.113.10, 198.51.100.0/24\n2001:db8::/48  ::ffff:192.0.2.1");
  assert.deepEqual(ok, { ok: true, rules: ["203.0.113.10", "198.51.100.0/24", "2001:db8::/48", "192.0.2.1"] });
  for (const bad of [
    "0.0.0.0/0",
    "10.0.0.0/8",
    "::/0",
    "2001:db8::/16",
    "1.2.3.4/33",
    "1.2.3",
    "a.b.c.d",
    "1.2.3.4/x",
  ]) {
    assert.equal(parseIpRules(bad).ok, false, bad);
  }
  assert.equal(parseIpRules(Array.from({ length: 11 }, (_, i) => `203.0.113.${i + 1}`).join(" ")).ok, false);
  assert.deepEqual(parseIpRules("203.0.113.10 203.0.113.10"), { ok: true, rules: ["203.0.113.10"] });
});

test("ipAllowed matches exact addresses and CIDR ranges of both families", () => {
  const rules = ["203.0.113.10", "198.51.100.0/24", "2001:db8:abcd::/48"];
  assert.equal(ipAllowed("203.0.113.10", rules), true);
  assert.equal(ipAllowed("203.0.113.11", rules), false);
  assert.equal(ipAllowed("198.51.100.77", rules), true);
  assert.equal(ipAllowed("198.51.101.1", rules), false);
  assert.equal(ipAllowed("2001:db8:abcd:1::5", rules), true);
  assert.equal(ipAllowed("2001:db8:abce::1", rules), false);
  assert.equal(ipAllowed("::ffff:203.0.113.10", rules), true, "a mapped IPv4 address counts as IPv4");
  assert.equal(ipAllowed(null, rules), false);
  assert.equal(ipAllowed("garbage", rules), false);
  assert.equal(ipAllowed("203.0.113.10", []), false);
});
