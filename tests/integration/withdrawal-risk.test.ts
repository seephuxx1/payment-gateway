import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import { useTestDatabase } from "../helpers/db";
import { createShop } from "../helpers/shop";

let db: Awaited<ReturnType<typeof useTestDatabase>>;
let assess: typeof import("@/features/withdrawals/services/withdrawal-risk.service").assessWithdrawal;
let query: typeof import("@/shared/db").query;
let request: typeof import("@/features/withdrawals").requestWithdrawal;
let register: typeof import("@/features/users").registerUser;
let shopId = 0;

const actor = { type: "member", id: 1, name: "t" } as never;

async function customer(first: string, ageHours: number, depositsBaht: number[], adjustmentBaht = 0): Promise<number> {
  const created = await register(shopId, {
    firstName: first,
    lastName: "Risk",
    bank: "KTB",
    accountNo: `${Math.floor(Math.random() * 9e9) + 1e9}`,
  });
  assert.ok(created.ok);
  const id = created.user.id;
  const now = Date.now();
  await query("UPDATE users SET created_at = $2 WHERE id = $1", [id, now - ageHours * 3_600_000]);
  let at = now - ageHours * 3_600_000 + 60_000;
  for (const baht of depositsBaht) {
    await query(
      `INSERT INTO deposits (user_id, merchant_id, amount_satang, base_satang, status, created_at, expires_at, paid_at)
       VALUES ($1, $2, $3, $3, 'paid', $4, $4, $4)`,
      [id, shopId, baht * 100, at],
    );
    await query(
      "INSERT INTO ledger (merchant_id, user_id, delta_satang, reason, created_at) VALUES ($1, $2, $3, 'deposit', $4)",
      [shopId, id, baht * 100, at],
    );
    await query("UPDATE users SET balance_satang = balance_satang + $2 WHERE id = $1", [id, baht * 100]);
    at += 3_600_000;
  }
  if (adjustmentBaht > 0) {
    await query(
      "INSERT INTO ledger (merchant_id, user_id, delta_satang, reason, created_at) VALUES ($1, $2, $3, 'adjustment', $4)",
      [shopId, id, adjustmentBaht * 100, now - 60_000],
    );
    await query("UPDATE users SET balance_satang = balance_satang + $2 WHERE id = $1", [id, adjustmentBaht * 100]);
  }
  return id;
}

async function ask(userId: number, baht: number) {
  const merchant = (await query("SELECT * FROM merchants WHERE id = $1", [shopId])).rows[0] as never;
  const result = await request(merchant, userId, baht * 100, actor);
  assert.ok(result.ok, JSON.stringify(result));
  const risk = await assess(shopId, result.withdrawal);
  assert.ok(risk);
  return risk;
}

before(async () => {
  db = await useTestDatabase();
  ({ query } = await import("@/shared/db"));
  ({ assessWithdrawal: assess } = await import("@/features/withdrawals/services/withdrawal-risk.service"));
  ({ requestWithdrawal: request } = await import("@/features/withdrawals"));
  ({ registerUser: register } = await import("@/features/users"));
  shopId = (await createShop("risk", "2228211233")).id;
  await query("UPDATE merchants SET withdraw_enabled = TRUE, min_withdraw_satang = 100 WHERE id = $1", [shopId]);
});

after(async () => db.close());

test("an established customer withdrawing what they deposited is low risk", async () => {
  const risk = await ask(await customer("Steady", 24 * 40, [500, 1500, 1000]), 1000);
  assert.equal(risk.level, "low");
});

test("a new account living on admin adjustments is high risk with clear reasons", async () => {
  const risk = await ask(await customer("Fresh", 3, [200], 5000), 4000);
  assert.equal(risk.level, "high");
  const warned = risk.checks.filter((c) => c.status !== "pass" && c.status !== "info").map((c) => c.key);
  for (const key of ["covered", "adjusted", "age"])
    assert.ok(warned.includes(key), `${key} should be flagged: ${warned}`);
});

test("a customer who never deposited is flagged as failing the deposit check", async () => {
  const risk = await ask(await customer("NoDeposit", 24 * 30, [], 3000), 1000);
  assert.equal(risk.checks.find((c) => c.key === "covered")?.status, "fail");
});

test("many requests inside a day raise the velocity flag", async () => {
  const id = await customer("Busy", 24 * 10, [3000]);
  let risk = await ask(id, 100);
  for (let i = 0; i < 4; i++) risk = await ask(id, 100);
  assert.equal(risk.checks.find((c) => c.key === "velocity")?.status, "fail");
});
