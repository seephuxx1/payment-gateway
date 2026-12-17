import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import { call } from "../helpers/api";
import { useTestDatabase } from "../helpers/db";
import { createShop, type TestShop } from "../helpers/shop";

let db: Awaited<ReturnType<typeof useTestDatabase>>;
let shop: TestShop;
let query: typeof import("@/shared/db").query;
let keys: typeof import("@/features/api-keys/services/api-key.service");
let usersRoute: typeof import("@/app/api/users/route");
let twoFactor: typeof import("@/features/auth/services/two-factor.service");
let totp: typeof import("@/shared/security/totp");
let memberId = 0;

const asIp = (ip: string) => ({ "x-forwarded-for": ip });
const getUser = (key: string, ip?: string) =>
  call(usersRoute.GET, "GET", "/api/users?bank=KTB&accountNo=1112223334", { key, headers: ip ? asIp(ip) : {} });

before(async () => {
  db = await useTestDatabase();
  ({ query } = await import("@/shared/db"));
  keys = await import("@/features/api-keys/services/api-key.service");
  usersRoute = await import("@/app/api/users/route");
  twoFactor = await import("@/features/auth/services/two-factor.service");
  totp = await import("@/shared/security/totp");
  shop = await createShop("ac-shop", "2228211233");
  const { createMember } = await import("@/features/team/services/member.service");
  const role = await query<{ id: number }>("SELECT id FROM merchant_roles WHERE merchant_id = $1 LIMIT 1", [shop.id]);
  const created = await createMember(shop.id, {
    email: "staff@ac.test",
    name: "พนักงาน",
    roleId: role.rows[0].id,
    password: "pass12345",
  });
  assert.ok(created.ok);
  memberId = created.member.id;
});

after(async () => db.close());

test("a key with server addresses works only from them, and refused calls are remembered", async () => {
  const made = await keys.createApiKey(shop.id, "pinned", ["users:read"], false, ["203.0.113.10", "198.51.100.0/24"]);
  assert.ok(made.ok);
  assert.deepEqual(made.row.allowed_ips, ["203.0.113.10", "198.51.100.0/24"]);

  const fromHome = await getUser(made.key, "203.0.113.10");
  assert.notEqual(fromHome.status, 403, "an allowed address gets through to the real endpoint");
  const fromRange = await getUser(made.key, "198.51.100.77");
  assert.notEqual(fromRange.status, 403);

  const refused = await getUser(made.key, "192.0.2.55");
  assert.equal(refused.status, 403);
  assert.deepEqual(refused.json, { error: "ip_not_allowed", ip: "192.0.2.55" });
  const missing = await getUser(made.key);
  assert.equal(missing.status, 403, "a call whose address cannot be told is refused");

  const forged = await getUser(made.key, "203.0.113.10, 192.0.2.55");
  assert.equal(forged.status, 403, "a forged left entry cannot borrow an allowed address");

  const row = (await query("SELECT * FROM merchant_api_keys WHERE id = $1", [made.row.id])).rows[0] as {
    blocked_ip: string;
    blocked_count: number;
    last_ip: string;
  };
  assert.equal(row.blocked_count, 3);
  assert.equal(row.blocked_ip, "192.0.2.55");
  await new Promise((resolve) => setTimeout(resolve, 100));
  const seen = (await query("SELECT last_ip FROM merchant_api_keys WHERE id = $1", [made.row.id])).rows[0] as {
    last_ip: string;
  };
  assert.equal(seen.last_ip, "198.51.100.77", "the last address that got through is shown");
});

test("changing a key's addresses takes effect at once and clears the refused-call record", async () => {
  const made = await keys.createApiKey(shop.id, "moving", ["users:read"], false, ["203.0.113.10"]);
  assert.ok(made.ok);
  assert.equal((await getUser(made.key, "192.0.2.55")).status, 403);
  assert.ok(await keys.updateApiKeyIps(shop.id, made.row.id, ["192.0.2.55"]));
  assert.notEqual((await getUser(made.key, "192.0.2.55")).status, 403);
  assert.equal((await getUser(made.key, "203.0.113.10")).status, 403);
  const row = (await query("SELECT blocked_count FROM merchant_api_keys WHERE id = $1", [made.row.id])).rows[0] as {
    blocked_count: number;
  };
  assert.ok(row.blocked_count <= 1, "the record restarts after the change");
  assert.equal(
    await keys.updateApiKeyIps(shop.id + 99, made.row.id, ["192.0.2.1"]),
    false,
    "another shop cannot edit it",
  );
});

test("keys made without addresses keep working from anywhere", async () => {
  assert.notEqual((await getUser(shop.key, "192.0.2.200")).status, 403);
  assert.notEqual((await getUser(shop.key)).status, 403);
});

test("2FA: setup needs a real code, then login needs a code, and a code works only once", async () => {
  const began = await twoFactor.beginEnrollment(memberId);
  assert.ok(began.ok);
  const stored = (await query("SELECT totp_secret FROM merchant_members WHERE id = $1", [memberId])).rows[0] as {
    totp_secret: string;
  };
  assert.notEqual(stored.totp_secret, began.secret, "the secret is stored encrypted");
  assert.equal(await twoFactor.verifySecondFactor(memberId, "123456"), false, "not active before it is confirmed");

  const now = Date.now();
  assert.deepEqual(await twoFactor.confirmEnrollment(memberId, "000000", now), { ok: false, error: "bad_code" });
  const code = totp.totpAt(began.secret, totp.stepAt(now));
  const confirmed = await twoFactor.confirmEnrollment(memberId, code, now);
  assert.ok(confirmed.ok);
  assert.equal(confirmed.recoveryCodes.length, 8);
  const enabled = (await query("SELECT totp_enabled_at FROM merchant_members WHERE id = $1", [memberId])).rows[0] as {
    totp_enabled_at: string | null;
  };
  assert.ok(enabled.totp_enabled_at);

  assert.equal(await twoFactor.verifySecondFactor(memberId, code, now), false, "the setup code cannot be used again");
  const next = totp.totpAt(began.secret, totp.stepAt(now) + 1);
  assert.equal(await twoFactor.verifySecondFactor(memberId, next, now), true);
  assert.equal(await twoFactor.verifySecondFactor(memberId, next, now), false, "replaying a code fails");
  assert.equal(await twoFactor.verifySecondFactor(memberId, "999999", now), false);
  assert.deepEqual(await twoFactor.beginEnrollment(memberId), { ok: false }, "cannot restart while enabled");

  (globalThis as { __recovery?: string[] }).__recovery = confirmed.recoveryCodes;
});

test("2FA: a recovery code works once and only once, new ones replace the old", async () => {
  const codes = (globalThis as { __recovery?: string[] }).__recovery!;
  assert.equal(await twoFactor.verifySecondFactor(memberId, codes[0].toLowerCase().replace("-", " ")), true);
  assert.equal(await twoFactor.verifySecondFactor(memberId, codes[0]), false, "used up");
  assert.equal(await twoFactor.verifySecondFactor(memberId, "AAAAA-AAAAA"), false);

  const fresh = await twoFactor.regenerateRecoveryCodes(memberId);
  assert.equal(await twoFactor.verifySecondFactor(memberId, codes[1]), false, "old codes stop working");
  assert.equal(await twoFactor.verifySecondFactor(memberId, fresh[0]), true);
});

test("2FA: turning it off (or an owner resetting it) clears everything; another shop cannot reset it", async () => {
  assert.equal(await twoFactor.clearTwoFactor(memberId, shop.id + 99), false);
  assert.equal(await twoFactor.clearTwoFactor(memberId, shop.id), true);
  const row = (await query("SELECT * FROM merchant_members WHERE id = $1", [memberId])).rows[0] as {
    totp_secret: string | null;
    totp_enabled_at: string | null;
    recovery_hashes: string[];
  };
  assert.equal(row.totp_secret, null);
  assert.equal(row.totp_enabled_at, null);
  assert.deepEqual(row.recovery_hashes, []);
  assert.equal(await twoFactor.verifySecondFactor(memberId, "123456"), false);
  assert.ok((await twoFactor.beginEnrollment(memberId)).ok, "it can be set up again");
});
