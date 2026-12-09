import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import { bankText, call, sign } from "../helpers/api";
import { useTestDatabase } from "../helpers/db";
import { createShop, type TestShop } from "../helpers/shop";

let db: Awaited<ReturnType<typeof useTestDatabase>>;
let a: TestShop;
let b: TestShop;
let routes: {
  users: typeof import("@/app/api/users/route");
  user: typeof import("@/app/api/users/[id]/route");
  deposits: typeof import("@/app/api/deposits/route");
  deposit: typeof import("@/app/api/deposits/[id]/route");
  depositCancel: typeof import("@/app/api/deposits/[id]/cancel/route");
  withdrawals: typeof import("@/app/api/withdrawals/route");
  withdrawal: typeof import("@/app/api/withdrawals/[id]/route");
  withdrawalCancel: typeof import("@/app/api/withdrawals/[id]/cancel/route");
  bank: typeof import("@/app/api/webhooks/bank/route");
};
let query: typeof import("@/shared/db").query;

const newUser = (shop: TestShop, account: string, extra: object = {}) =>
  call(routes.users.POST, "POST", "/api/users", {
    key: shop.key,
    body: { firstName: "ลูกค้า", lastName: "ทดสอบ", bank: "KTB", accountNo: account, ...extra },
  });
const newDeposit = (shop: TestShop, body: object) =>
  call(routes.deposits.POST, "POST", "/api/deposits", { key: shop.key, body });
const newWithdrawal = (shop: TestShop, body: object, key = shop.key) =>
  call(routes.withdrawals.POST, "POST", "/api/withdrawals", { key, body });
const ingest = (shop: TestShop, payload: object | string, secret = shop.webhookSecret) => {
  const raw = typeof payload === "string" ? payload : JSON.stringify(payload);
  return call(routes.bank.POST, "POST", "/api/webhooks/bank", {
    key: shop.key,
    raw,
    headers: { "x-signature": sign(raw, secret) },
  });
};

before(async () => {
  db = await useTestDatabase();
  query = (await import("@/shared/db")).query;
  routes = {
    users: await import("@/app/api/users/route"),
    user: await import("@/app/api/users/[id]/route"),
    deposits: await import("@/app/api/deposits/route"),
    deposit: await import("@/app/api/deposits/[id]/route"),
    depositCancel: await import("@/app/api/deposits/[id]/cancel/route"),
    withdrawals: await import("@/app/api/withdrawals/route"),
    withdrawal: await import("@/app/api/withdrawals/[id]/route"),
    withdrawalCancel: await import("@/app/api/withdrawals/[id]/cancel/route"),
    bank: await import("@/app/api/webhooks/bank/route"),
  };
  a = await createShop("shop-a", "2228211233");
  b = await createShop("shop-b", "5556667778");
  await query("UPDATE merchants SET withdraw_enabled = TRUE, min_withdraw_satang = 10000 WHERE id = $1", [a.id]);
});

after(async () => db.close());

test("authentication: missing, wrong, wrong scheme, wrong scope", async () => {
  assert.equal((await call(routes.user.GET, "GET", "/api/users/1", { id: "1" })).status, 401);
  assert.equal((await call(routes.user.GET, "GET", "/api/users/1", { id: "1", key: "pgk_nonsense" })).status, 401);
  const basic = await call(routes.user.GET, "GET", "/api/users/1", {
    id: "1",
    headers: { authorization: `Basic ${a.key}` },
  });
  assert.equal(basic.status, 401);
  const lower = await call(routes.user.GET, "GET", "/api/users/1", {
    id: "1",
    headers: { authorization: `bearer ${a.key}` },
  });
  assert.notEqual(lower.status, 401);
  const scope = await call(routes.users.POST, "POST", "/api/users", { key: a.readOnlyKey, body: {} });
  assert.deepEqual([scope.status, scope.json.error, scope.json.scope], [403, "insufficient_scope", "users:write"]);
});

test("a suspended, pending or revoked key/shop is refused", async () => {
  const shop = await createShop("shop-c", "7778889990");
  await query("UPDATE merchants SET status = 'suspended' WHERE id = $1", [shop.id]);
  assert.equal(
    (await call(routes.user.GET, "GET", "/api/users/1", { id: "1", key: shop.key })).json.error,
    "merchant_suspended",
  );
  await query("UPDATE merchants SET status = 'pending' WHERE id = $1", [shop.id]);
  assert.equal(
    (await call(routes.user.GET, "GET", "/api/users/1", { id: "1", key: shop.key })).json.error,
    "merchant_pending",
  );
  await query("UPDATE merchants SET status = 'active' WHERE id = $1", [shop.id]);
  await query("UPDATE merchant_api_keys SET revoked_at = 1 WHERE merchant_id = $1 AND label = 'full'", [shop.id]);
  assert.equal((await call(routes.user.GET, "GET", "/api/users/1", { id: "1", key: shop.key })).status, 401);
});

test("users: create, duplicate hands back the existing id, validation, strict ids", async () => {
  const created = await newUser(a, "1110001111");
  assert.equal(created.status, 201);
  assert.equal(created.json.balance, "0.00");
  const duplicate = await newUser(a, "111-000-1111");
  assert.deepEqual(
    [duplicate.status, duplicate.json.error, duplicate.json.id],
    [409, "account_already_registered", created.json.id],
  );

  for (const [extra, error] of [
    [{ firstName: "" }, "invalid_first_name"],
    [{ lastName: "y".repeat(61) }, "invalid_last_name"],
    [{ bank: "NOPE" }, "invalid_bank"],
    [{ accountNo: "123" }, "invalid_account_no"],
    [{ accountNo: 1110009999 }, "invalid_account_no"],
  ] as const) {
    const result = await newUser(a, "1110009999", extra);
    assert.deepEqual([result.status, result.json.error], [400, error], JSON.stringify(extra));
  }
  assert.equal(
    (await call(routes.users.POST, "POST", "/api/users", { key: a.key, raw: "{oops" })).json.error,
    "invalid_json",
  );
  assert.equal(
    (await call(routes.users.POST, "POST", "/api/users", { key: a.key, raw: "x".repeat(40_000) })).status,
    413,
  );

  for (const id of ["abc", "1e3", "0", "-1", "99999999999999999999", "1.5", "0x10"]) {
    assert.equal((await call(routes.user.GET, "GET", "/api/users/x", { id, key: a.key })).status, 404, id);
  }
  const lookup = await call(routes.users.GET, "GET", "/api/users?bank=KTB&accountNo=1110001111", { key: a.key });
  assert.equal(lookup.json.id, created.json.id);
  assert.equal((await call(routes.users.GET, "GET", "/api/users?bank=KTB", { key: a.key })).status, 400);
});

test("shops cannot see each other's customers, deposits or withdrawals", async () => {
  const mine = (await newUser(a, "1110002222")).json;
  assert.equal((await call(routes.user.GET, "GET", "/api/users/x", { id: String(mine.id), key: b.key })).status, 404);
  assert.equal(
    (await call(routes.users.GET, "GET", "/api/users?bank=KTB&accountNo=1110002222", { key: b.key })).status,
    404,
  );
  const deposit = (await newDeposit(a, { userId: mine.id, amountBaht: 100 })).json;
  assert.equal(
    (await call(routes.deposit.GET, "GET", "/api/deposits/x", { id: String(deposit.id), key: b.key })).status,
    404,
  );
  assert.equal(
    (await call(routes.depositCancel.POST, "POST", "/x", { id: String(deposit.id), key: b.key })).status,
    404,
  );
  const sameAccountElsewhere = await newUser(b, "1110002222");
  assert.equal(sameAccountElsewhere.status, 201);
  const foreignReceiver = await newDeposit(a, { userId: mine.id, amountBaht: 100, receiverId: b.receiverId });
  assert.deepEqual([foreignReceiver.status, foreignReceiver.json.error], [409, "receiver_not_configured"]);
});

test("deposits: shape, idempotent reference, strict amount and option validation", async () => {
  const user = (await newUser(a, "1110003333")).json;
  const created = await newDeposit(a, {
    userId: user.id,
    amountBaht: 100,
    externalRef: "ORD-1",
    returnUrl: "https://shop.example.com/back",
  });
  assert.equal(created.status, 201);
  assert.equal(created.json.matchBy, "amount");
  assert.ok(
    /^\d+\.\d{2}$/.test(created.json.payAmount) &&
      Number(created.json.payAmount) > 100 &&
      Number(created.json.payAmount) < 101,
  );
  assert.deepEqual(created.json.payTo, { bank: "KBANK", accountNo: a.accountNo, accountName: "SHOP" });
  assert.match(created.json.payUrl, /^http:\/\/test\.local\/pay\/\S+$/);

  const replay = await newDeposit(a, { userId: user.id, amountBaht: 100, externalRef: "ORD-1" });
  assert.deepEqual([replay.status, replay.json.id], [200, created.json.id]);
  assert.equal(
    (await newDeposit(a, { userId: user.id, amountBaht: 200, externalRef: "ORD-1" })).json.error,
    "external_ref_conflict",
  );

  for (const amountBaht of ["100", 100.5, null, undefined, "", true, [100], "1e2"]) {
    assert.equal(
      (await newDeposit(a, { userId: user.id, amountBaht })).json.error,
      "invalid_amount",
      String(amountBaht),
    );
  }
  for (const amountBaht of [5, 0, -100, 60_000, 1e15]) {
    assert.equal(
      (await newDeposit(a, { userId: user.id, amountBaht })).json.error,
      "amount_out_of_range",
      String(amountBaht),
    );
  }
  for (const userId of ["abc", 0, -1, 1.5, "99999999999999999999", null]) {
    assert.equal((await newDeposit(a, { userId, amountBaht: 100 })).status, 404, String(userId));
  }
  assert.equal(
    (await newDeposit(a, { userId: user.id, amountBaht: 100, externalRef: "has space" })).json.error,
    "invalid_external_ref",
  );
  for (const callbackUrl of ["ftp://x.com", "javascript:alert(1)", "https://u:p@x.com/h", "not a url"]) {
    assert.equal(
      (await newDeposit(a, { userId: user.id, amountBaht: 100, callbackUrl })).json.error,
      "invalid_callback_url",
      callbackUrl,
    );
  }
  assert.equal(
    (await newDeposit(a, { userId: user.id, amountBaht: 100, returnUrl: "javascript:alert(1)" })).json.error,
    "invalid_return_url",
  );
  assert.equal(
    (await newDeposit(a, { userId: user.id, amountBaht: 100, receiverId: "abc" })).json.error,
    "invalid_receiver_id",
  );
});

test("deposits: parallel creates with one reference give one deposit; same base amounts get distinct pay amounts", async () => {
  const user = (await newUser(a, "1110004444")).json;
  const same = await Promise.all(
    Array.from({ length: 6 }, () => newDeposit(a, { userId: user.id, amountBaht: 150, externalRef: "PAR-1" })),
  );
  assert.equal(new Set(same.map((r) => r.json.id)).size, 1);
  const distinct = await Promise.all(
    Array.from({ length: 8 }, (_, i) => newDeposit(a, { userId: user.id, amountBaht: 300, externalRef: `AMT-${i}` })),
  );
  assert.equal(new Set(distinct.map((r) => r.json.payAmount)).size, 8);
});

test("paying by bank message: webhook auth, validation, matching, replay and cancel rules", async () => {
  const user = (await newUser(a, "1110005555")).json;
  const deposit = (await newDeposit(a, { userId: user.id, amountBaht: 500, externalRef: "PAY-1" })).json;
  const text = bankText(a.accountNo, deposit.payAmount);

  assert.equal(
    (await call(routes.bank.POST, "POST", "/x", { key: a.key, raw: JSON.stringify({ eventId: "e", text }) })).status,
    401,
  );
  assert.equal((await ingest(a, { eventId: "e-wrong", text }, b.webhookSecret)).status, 401);
  assert.equal((await ingest(a, "{oops")).json.error, "invalid_json");
  assert.equal((await ingest(a, { text })).json.error, "invalid_payload");
  assert.equal((await ingest(a, { eventId: "e", text, occurredAt: "yesterday-ish" })).status, 400);
  assert.equal((await ingest(a, { eventId: "e", text: "x".repeat(70_000) })).status, 413);
  assert.equal(
    (await ingest(a, { eventId: "e-nomask", text: "บัญชีหลัก(xxx-x-x0000-x) ฝาก/รับเงิน 10.01 บาท (รับโอนเงิน)" })).status,
    404,
  );
  assert.equal((await ingest(a, { eventId: "e-foreign", receiverId: b.receiverId, text })).status, 404);

  const paid = await ingest(a, { eventId: "evt-pay", text });
  assert.deepEqual([paid.json.result, paid.json.userId], ["matched", user.id]);
  assert.equal((await ingest(a, { eventId: "evt-pay", text })).json.result, "duplicate");
  const status = await call(routes.deposit.GET, "GET", "/x", { id: String(deposit.id), key: a.key });
  assert.equal(status.json.status, "paid");
  const balance = await call(routes.user.GET, "GET", "/x", { id: String(user.id), key: a.key });
  assert.equal(balance.json.balance, deposit.payAmount);
  assert.equal(
    (await call(routes.depositCancel.POST, "POST", "/x", { id: String(deposit.id), key: a.key })).json.error,
    "already_paid",
  );

  const other = (await newDeposit(a, { userId: user.id, amountBaht: 400 })).json;
  assert.equal(
    (await call(routes.depositCancel.POST, "POST", "/x", { id: String(other.id), key: a.key })).json.status,
    "cancelled",
  );
  assert.equal((await call(routes.depositCancel.POST, "POST", "/x", { id: String(other.id), key: a.key })).status, 409);
  assert.equal(
    (await ingest(a, { eventId: "evt-after-cancel", text: bankText(a.accountNo, other.payAmount) })).json.result,
    "unmatched",
  );
});

async function fund(userId: number, baht: number): Promise<void> {
  const deposit = (await newDeposit(a, { userId, amountBaht: baht, externalRef: `FUND-${userId}-${baht}` })).json;
  await ingest(a, { eventId: `fund-${deposit.id}`, text: bankText(a.accountNo, deposit.payAmount) });
}

test("withdrawals: hold, replay, validation, cancel refund, scope", async () => {
  const user = (await newUser(a, "1110006666")).json;
  assert.equal((await newWithdrawal(a, { userId: user.id, amountBaht: 100 })).json.error, "insufficient_balance");
  await fund(user.id, 1000);

  const created = await newWithdrawal(a, { userId: user.id, amountBaht: 300, externalRef: "WD-1" });
  assert.equal(created.status, 201);
  assert.equal(created.json.destination.accountNo, "1110006666");
  const replay = await newWithdrawal(a, { userId: user.id, amountBaht: 300, externalRef: "WD-1" });
  assert.deepEqual([replay.status, replay.json.id], [200, created.json.id]);
  assert.equal(
    (await newWithdrawal(a, { userId: user.id, amountBaht: 301, externalRef: "WD-1" })).json.error,
    "external_ref_conflict",
  );

  const held = Number((await call(routes.user.GET, "GET", "/x", { id: String(user.id), key: a.key })).json.balance);
  assert.ok(held > 700 && held < 701, `balance after one hold: ${held}`);

  for (const amountBaht of ["300", 0, -5, 100.123, null, true]) {
    assert.equal(
      (await newWithdrawal(a, { userId: user.id, amountBaht })).json.error,
      "invalid_amount",
      String(amountBaht),
    );
  }
  const small = await newWithdrawal(a, { userId: user.id, amountBaht: 5 });
  assert.deepEqual([small.status, small.json.error, small.json.min], [400, "amount_out_of_range", "100.00"]);
  assert.equal(
    (await newWithdrawal(a, { userId: user.id, amountBaht: 100, externalRef: "has space" })).json.error,
    "invalid_external_ref",
  );
  assert.equal((await newWithdrawal(a, { userId: user.id, amountBaht: 100 }, a.readOnlyKey)).status, 403);
  assert.equal(
    (await call(routes.withdrawal.GET, "GET", "/x", { id: String(created.json.id), key: b.key })).status,
    404,
  );

  const cancelled = await call(routes.withdrawalCancel.POST, "POST", "/x", { id: String(created.json.id), key: a.key });
  assert.equal(cancelled.json.status, "cancelled");
  const refunded = Number((await call(routes.user.GET, "GET", "/x", { id: String(user.id), key: a.key })).json.balance);
  assert.ok(refunded > 1000 && refunded < 1001, `refunded balance: ${refunded}`);
  assert.equal(
    (await call(routes.withdrawalCancel.POST, "POST", "/x", { id: String(created.json.id), key: a.key })).json.error,
    "invalid_state",
  );
});

test("withdrawals: parallel requests never overdraw", async () => {
  const user = (await newUser(a, "1110007777")).json;
  await fund(user.id, 700);
  const balance = Number((await call(routes.user.GET, "GET", "/x", { id: String(user.id), key: a.key })).json.balance);
  const attempts = await Promise.all(
    Array.from({ length: 8 }, (_, i) => newWithdrawal(a, { userId: user.id, amountBaht: 300, externalRef: `PW-${i}` })),
  );
  assert.equal(attempts.filter((r) => r.status === 201).length, Math.floor(balance / 300));
  assert.ok(attempts.every((r) => r.status === 201 || r.status === 409));
  assert.ok(Number((await call(routes.user.GET, "GET", "/x", { id: String(user.id), key: a.key })).json.balance) >= 0);
});

test("rate limiting answers 429 with retry-after, per key", async () => {
  const { checkRateLimit } = await import("@/features/auth/services/rate-limit.service");
  const results = Array.from({ length: 5 }, () => checkRateLimit("unit-key", 3, 1_000));
  assert.deepEqual(
    results.map((r) => r.allowed),
    [true, true, true, false, false],
  );
  assert.ok(results[3].retryAfterSeconds >= 1);
  assert.equal(checkRateLimit("other-key", 3, 1_000).allowed, true);
});
