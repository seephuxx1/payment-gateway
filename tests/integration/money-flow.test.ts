import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import { useTestDatabase } from "../helpers/db";
import { createShop, type TestShop } from "../helpers/shop";

let db: Awaited<ReturnType<typeof useTestDatabase>>;
let shop: TestShop;
let customers: { a: number; b: number };

// Application modules are imported after the database exists, because they connect lazily on first use.
let app: {
  query: typeof import("@/shared/db").query;
  processBankEvent: typeof import("@/features/bank-events").processBankEvent;
  createDeposit: typeof import("@/features/deposits").createDeposit;
  registerUser: typeof import("@/features/users").registerUser;
  creditEventToCustomer: typeof import("@/features/review/services/review.service").creditEventToCustomer;
};

const text = (amount: string) => `บัญชีหลัก(xxx-x-x${shop.accountNo.slice(-4)}-x) ฝาก/รับเงิน ${amount} บาท (รับโอนเงิน)`;
const event = (eventId: string, amount: string, occurredAt?: number) =>
  app.processBankEvent(shop.id, shop.receiverId, { eventId, text: text(amount), occurredAt });
const balance = async (userId: number) =>
  Number((await app.query("SELECT balance_satang AS b FROM users WHERE id = $1", [userId])).rows[0].b);
const open = async (userId: number, baseSatang: number) => {
  const result = await app.createDeposit(shop.id, userId, baseSatang, { receiverId: shop.receiverId } as never);
  assert.ok(result.ok);
  return result.deposit;
};
const payText = (satang: number) => (satang / 100).toFixed(2);

before(async () => {
  db = await useTestDatabase();
  const [{ query }, { processBankEvent }, { createDeposit }, { registerUser }, { creditEventToCustomer }] =
    await Promise.all([
      import("@/shared/db"),
      import("@/features/bank-events"),
      import("@/features/deposits"),
      import("@/features/users"),
      import("@/features/review/services/review.service"),
    ]);
  app = { query, processBankEvent, createDeposit, registerUser, creditEventToCustomer };
  shop = await createShop("money", "2228211233");
  const make = async (first: string, account: string) => {
    const created = await registerUser(shop.id, {
      firstName: first,
      lastName: "Tester",
      bank: "KTB",
      accountNo: account,
    });
    assert.ok(created.ok);
    return created.user.id;
  };
  customers = { a: await make("Ann", "1110001111"), b: await make("Bob", "2220002222") };
});

after(async () => db.close());

test("a bank message credits once; reading it again changes nothing", async () => {
  const deposit = await open(customers.a, 10_000);
  const first = await event("m-1", payText(deposit.amount_satang), Date.now());
  assert.equal(first.result, "matched");
  assert.equal((await event("m-1", payText(deposit.amount_satang), Date.now())).result, "duplicate");
  assert.equal(await balance(customers.a), deposit.amount_satang);
});

test("identical events arriving at the same moment still credit exactly once", async () => {
  const deposit = await open(customers.b, 40_000);
  const before = await balance(customers.b);
  const results = await Promise.all(
    [1, 2, 3, 4].map(() => event("m-race", payText(deposit.amount_satang), Date.now())),
  );
  assert.equal(results.filter((r) => r.result === "matched").length, 1);
  assert.equal(await balance(customers.b), before + deposit.amount_satang);
});

test("a transfer made while the system was down is credited after its deposit expired", async () => {
  const deposit = await open(customers.b, 20_000);
  const past = Date.now() - 40 * 60_000;
  await app.query("UPDATE deposits SET created_at = $2, expires_at = $3, status = 'expired' WHERE id = $1", [
    deposit.id,
    past - 60_000,
    past + 14 * 60_000,
  ]);
  const result = await event("m-late", payText(deposit.amount_satang), past + 5 * 60_000);
  assert.equal(result.result, "matched");
  const row = (await app.query("SELECT status FROM deposits WHERE id = $1", [deposit.id])).rows[0];
  assert.equal(row.status, "paid");
});

test("a message older than a deposit never pays that deposit; it can be re-evaluated later", async () => {
  const deposit = await open(customers.a, 30_000);
  const startingBalance = await balance(customers.a);
  const old = Date.now() - 20 * 60_000;
  assert.equal((await event("m-old", payText(deposit.amount_satang), old)).result, "unmatched");
  assert.equal(await balance(customers.a), startingBalance);

  // The same event is judged again once a deposit that was open at that time exists.
  await app.query("UPDATE deposits SET created_at = $2, expires_at = $3 WHERE id = $1", [
    deposit.id,
    Date.now() - 30 * 60_000,
    Date.now() + 5 * 60_000,
  ]);
  assert.equal((await event("m-old", payText(deposit.amount_satang), old)).result, "matched");
  assert.equal((await event("m-old", payText(deposit.amount_satang), old)).result, "duplicate");
});

test("a manual credit settles the event for good", async () => {
  const unmatched = await event("m-manual", "66.66", Date.now());
  assert.equal(unmatched.result, "unmatched");
  const eventId = (await app.query("SELECT id FROM bank_events WHERE event_id = 'm-manual'")).rows[0].id;
  const startingBalance = await balance(customers.b);
  const credited = await app.creditEventToCustomer(shop.id, eventId, customers.b, {
    type: "member",
    id: 1,
    name: "t",
  } as never);
  assert.ok(credited.ok);
  assert.equal((await event("m-manual", "66.66", Date.now())).result, "duplicate");
  assert.equal(await balance(customers.b), startingBalance + 6_666);
});

test("every customer's balance equals the sum of their ledger lines", async () => {
  const rows = (
    await app.query(
      `SELECT u.id, u.balance_satang AS balance, COALESCE(sum(l.delta_satang), 0) AS ledger
       FROM users u LEFT JOIN ledger l ON l.user_id = u.id GROUP BY u.id`,
    )
  ).rows;
  assert.ok(rows.length > 0);
  for (const row of rows) assert.equal(String(row.balance), String(row.ledger), `customer ${row.id}`);
  const duplicates = await app.query("SELECT event_id FROM bank_events GROUP BY event_id HAVING count(*) > 1");
  assert.equal(duplicates.rowCount, 0);
});
