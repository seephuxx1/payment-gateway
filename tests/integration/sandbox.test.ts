import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import { call } from "../helpers/api";
import { useTestDatabase } from "../helpers/db";
import { createShop, type TestShop } from "../helpers/shop";

let db: Awaited<ReturnType<typeof useTestDatabase>>;
let live: TestShop;
let query: typeof import("@/shared/db").query;
let sandboxId = 0;
let testKey = "";
let routes: {
  users: typeof import("@/app/api/users/route");
  deposits: typeof import("@/app/api/deposits/route");
  deposit: typeof import("@/app/api/deposits/[id]/route");
  withdrawals: typeof import("@/app/api/withdrawals/route");
  pay: typeof import("@/app/api/sandbox/deposits/[id]/pay/route");
  credit: typeof import("@/app/api/sandbox/users/[id]/credit/route");
  action: typeof import("@/app/api/sandbox/withdrawals/[id]/[action]/route");
};
let sandbox: typeof import("@/features/sandbox");

const sandboxCall = (method: string, url: string, body?: unknown) =>
  call(routes.users.POST, method, url, { key: testKey, body });

async function withdrawalAction(id: number, action: string, key = testKey, body?: unknown) {
  const response = await routes.action.POST(
    new Request(`http://test.local/api/sandbox/withdrawals/${id}/${action}`, {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: String(id), action }) },
  );
  return { status: response.status, json: await response.json() };
}

before(async () => {
  db = await useTestDatabase();
  ({ query } = await import("@/shared/db"));
  sandbox = await import("@/features/sandbox");
  routes = {
    users: await import("@/app/api/users/route"),
    deposits: await import("@/app/api/deposits/route"),
    deposit: await import("@/app/api/deposits/[id]/route"),
    withdrawals: await import("@/app/api/withdrawals/route"),
    pay: await import("@/app/api/sandbox/deposits/[id]/pay/route"),
    credit: await import("@/app/api/sandbox/users/[id]/credit/route"),
    action: await import("@/app/api/sandbox/withdrawals/[id]/[action]/route"),
  };
  live = await createShop("sbx-live", "2228211233");
  const parent = (await query("SELECT * FROM merchants WHERE id = $1", [live.id])).rows[0] as never;
  const created = await sandbox.ensureSandbox(parent);
  sandboxId = created.id;
  const { createApiKey } = await import("@/features/api-keys/services/api-key.service");
  const { ALL_API_SCOPES } = await import("@/features/api-keys/constants/api-scopes");
  const key = await createApiKey(sandboxId, "test", ALL_API_SCOPES, true);
  assert.ok(key.ok);
  testKey = key.key;
});

after(async () => db.close());

test("the sandbox is a separate merchant with its own test account, created once", async () => {
  const parent = (await query("SELECT * FROM merchants WHERE id = $1", [live.id])).rows[0] as never;
  const again = await sandbox.ensureSandbox(parent);
  assert.equal(again.id, sandboxId);
  assert.notEqual(sandboxId, live.id);
  assert.equal(again.sandbox_of, live.id);
  assert.equal(again.withdraw_enabled, true);
  const receivers = await query("SELECT bank, account_no FROM receiver_accounts WHERE merchant_id = $1", [sandboxId]);
  assert.equal(receivers.rows.length, 1);
  assert.equal((receivers.rows[0] as { bank: string }).bank, "KBANK");
});

test("test keys carry their own prefix", () => {
  assert.match(testKey, /^pgk_test_/);
  assert.doesNotMatch(live.key, /^pgk_test_/);
});

test("a test key creates test data only; the live shop sees none of it", async () => {
  const made = await sandboxCall("POST", "/api/users", {
    firstName: "ทดสอบ",
    lastName: "หนึ่ง",
    bank: "KTB",
    accountNo: "1112223334",
  });
  assert.equal(made.status, 201);
  const sandboxUsers = await query("SELECT count(*)::int AS n FROM users WHERE merchant_id = $1", [sandboxId]);
  const liveUsers = await query("SELECT count(*)::int AS n FROM users WHERE merchant_id = $1", [live.id]);
  assert.equal((sandboxUsers.rows[0] as { n: number }).n, 1);
  assert.equal((liveUsers.rows[0] as { n: number }).n, 0);

  const liveUser = await call(routes.users.POST, "POST", "/api/users", {
    key: live.key,
    body: { firstName: "จริง", lastName: "หนึ่ง", bank: "KTB", accountNo: "1112223334" },
  });
  assert.equal(liveUser.status, 201, "the same bank account can exist in both worlds");

  const liveDeposit = await call(routes.deposits.POST, "POST", "/api/deposits", {
    key: live.key,
    body: { userId: liveUser.json.id, amountBaht: 100 },
  });
  assert.equal(liveDeposit.status, 201);
  const peek = await call(routes.deposit.GET, "GET", `/api/deposits/${liveDeposit.json.id}`, {
    key: testKey,
    id: String(liveDeposit.json.id),
  });
  assert.equal(peek.status, 404, "a test key cannot read a live deposit");
});

test("a live key cannot use the sandbox endpoints", async () => {
  const response = await routes.pay.POST(
    new Request("http://test.local/api/sandbox/deposits/1/pay", {
      method: "POST",
      headers: { authorization: `Bearer ${live.key}` },
    }),
    { params: Promise.resolve({ id: "1" }) },
  );
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, "sandbox_only");
  assert.equal((await withdrawalAction(1, "pay", live.key)).status, 403);
});

test("deposit: create with a test key, simulate the payment, credit and webhook follow", async () => {
  const { createEndpoint } = await import("@/features/webhooks/services/endpoint.service");
  await createEndpoint(sandboxId, { url: "https://hooks.invalid/test", description: null, events: ["deposit.paid"] });

  const user = (await query<{ id: number }>("SELECT id FROM users WHERE merchant_id = $1", [sandboxId])).rows[0];
  const created = await call(routes.deposits.POST, "POST", "/api/deposits", {
    key: testKey,
    body: { userId: user.id, amountBaht: 100, externalRef: "ORDER-1" },
  });
  assert.equal(created.status, 201);
  assert.equal(created.json.status, "pending");

  const paid = await call(routes.pay.POST, "POST", `/api/sandbox/deposits/${created.json.id}/pay`, {
    key: testKey,
    id: String(created.json.id),
  });
  assert.equal(paid.status, 200, JSON.stringify(paid.json));
  assert.equal(paid.json.status, "paid");

  const balance = await query<{ balance_satang: string }>("SELECT balance_satang FROM users WHERE id = $1", [user.id]);
  assert.equal(Number(balance.rows[0].balance_satang), Number(created.json.payAmount.replace(".", "")));

  const deliveries = await query<{ payload: string }>(
    "SELECT payload FROM webhook_deliveries WHERE merchant_id = $1 AND event = 'deposit.paid'",
    [sandboxId],
  );
  assert.equal(deliveries.rows.length, 1);
  assert.equal(JSON.parse(deliveries.rows[0].payload).livemode, false, "test events say they are not live");

  const again = await call(routes.pay.POST, "POST", `/api/sandbox/deposits/${created.json.id}/pay`, {
    key: testKey,
    id: String(created.json.id),
  });
  assert.equal(again.status, 409, "paying twice is refused");
});

test("withdrawal: give test credit, request, approve, pay; and reject returns the credit", async () => {
  const user = (await query<{ id: number }>("SELECT id FROM users WHERE merchant_id = $1", [sandboxId])).rows[0];
  const credited = await call(routes.credit.POST, "POST", `/api/sandbox/users/${user.id}/credit`, {
    key: testKey,
    id: String(user.id),
    body: { amountBaht: 1000 },
  });
  assert.equal(credited.status, 200);
  assert.match(credited.json.balance, /^1\d\d\d\.\d\d$/);

  const bad = await call(routes.credit.POST, "POST", `/api/sandbox/users/${user.id}/credit`, {
    key: testKey,
    id: String(user.id),
    body: { amountBaht: -5 },
  });
  assert.equal(bad.status, 400);

  const request = (baht: number) =>
    call(routes.withdrawals.POST, "POST", "/api/withdrawals", {
      key: testKey,
      body: { userId: user.id, amountBaht: baht },
    });
  const first = await request(300);
  assert.equal(first.status, 201, JSON.stringify(first.json));
  assert.equal((await withdrawalAction(first.json.id, "approve")).json.status, "approved");
  const done = await withdrawalAction(first.json.id, "pay");
  assert.equal(done.json.status, "paid");
  assert.equal((await withdrawalAction(first.json.id, "pay")).status, 409);

  const before = Number(
    (await query<{ b: string }>("SELECT balance_satang AS b FROM users WHERE id = $1", [user.id])).rows[0].b,
  );
  const second = await request(200);
  assert.equal(second.status, 201);
  const rejected = await withdrawalAction(second.json.id, "reject", testKey, { reason: "ไม่ผ่านการตรวจ" });
  assert.equal(rejected.json.status, "rejected");
  const after = Number(
    (await query<{ b: string }>("SELECT balance_satang AS b FROM users WHERE id = $1", [user.id])).rows[0].b,
  );
  assert.equal(after, before, "a rejected withdrawal gives the credit back");
  assert.equal((await withdrawalAction(999999, "pay")).status, 404);
  assert.equal((await withdrawalAction(second.json.id, "explode")).status, 404);
});

test("live events say livemode true", async () => {
  const { createEndpoint } = await import("@/features/webhooks/services/endpoint.service");
  await createEndpoint(live.id, { url: "https://hooks.invalid/live", description: null, events: ["customer.created"] });
  const made = await call(routes.users.POST, "POST", "/api/users", {
    key: live.key,
    body: { firstName: "จริง", lastName: "สอง", bank: "KTB", accountNo: "5556667778" },
  });
  assert.equal(made.status, 201);
  await new Promise((resolve) => setTimeout(resolve, 100));
  const rows = await query<{ payload: string }>(
    "SELECT payload FROM webhook_deliveries WHERE merchant_id = $1 AND event = 'customer.created'",
    [live.id],
  );
  assert.equal(JSON.parse(rows.rows[0].payload).livemode, true);
});

test("sample events have a payload for every event type", () => {
  for (const event of [
    "deposit.paid",
    "deposit.cancelled",
    "withdrawal.requested",
    "withdrawal.paid",
    "withdrawal.rejected",
    "customer.created",
    "balance.adjusted",
    "webhook.test",
  ] as const) {
    const data = sandbox.sampleEventData(event);
    assert.ok(Object.keys(data).length > 0, event);
  }
});

test("reset wipes test data but keeps keys, the test account and webhook endpoints", async () => {
  const sandboxRow = (await query("SELECT * FROM merchants WHERE id = $1", [sandboxId])).rows[0] as never;
  await sandbox.resetSandbox(sandboxRow);
  for (const table of ["users", "deposits", "withdrawals", "ledger", "webhook_deliveries"]) {
    const n = await query(`SELECT count(*)::int AS n FROM ${table} WHERE merchant_id = $1`, [sandboxId]);
    assert.equal((n.rows[0] as { n: number }).n, 0, table);
  }
  assert.equal(
    (
      (
        await query("SELECT count(*)::int AS n FROM merchant_api_keys WHERE merchant_id = $1 AND revoked_at IS NULL", [
          sandboxId,
        ])
      ).rows[0] as { n: number }
    ).n,
    1,
  );
  assert.equal(
    (
      (await query("SELECT count(*)::int AS n FROM receiver_accounts WHERE merchant_id = $1", [sandboxId])).rows[0] as {
        n: number;
      }
    ).n,
    1,
  );
  assert.equal(
    (
      (await query("SELECT count(*)::int AS n FROM webhook_endpoints WHERE merchant_id = $1", [sandboxId])).rows[0] as {
        n: number;
      }
    ).n,
    1,
  );
  const stillLive = await query("SELECT count(*)::int AS n FROM users WHERE merchant_id = $1", [live.id]);
  assert.ok((stillLive.rows[0] as { n: number }).n >= 2, "live data untouched");
  const works = await sandboxCall("POST", "/api/users", {
    firstName: "ใหม่",
    lastName: "หลังรีเซ็ต",
    bank: "KTB",
    accountNo: "7778889990",
  });
  assert.equal(works.status, 201, "the test key still works after a reset");
});

test("reset refuses to run on a live merchant", async () => {
  const liveRow = (await query("SELECT * FROM merchants WHERE id = $1", [live.id])).rows[0] as never;
  assert.throws(() => sandbox.resetSandbox(liveRow), /not a sandbox/);
});
