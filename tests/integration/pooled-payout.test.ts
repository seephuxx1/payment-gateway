import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import { useTestDatabase } from "../helpers/db";
import { createShop, type TestShop } from "../helpers/shop";

// Pooled payouts: depositors pay an approved withdrawal's account directly; confirmed amounts add up to the payout.

let db: Awaited<ReturnType<typeof useTestDatabase>>;
let shop: TestShop;
let query: typeof import("@/shared/db").query;
let wd: typeof import("@/features/withdrawals/services/withdrawal.service");
let pool: typeof import("@/features/withdrawals/services/pooled-payout.service");
let slips: typeof import("@/features/slips/services/slip.service");
const users: number[] = [];
let withdrawerId = 0;
const actor = { type: "member", id: 1, name: "แอดมิน" } as never;
let seq = 0;

async function merchant() {
  return (await query("SELECT * FROM merchants WHERE id = $1", [shop.id])).rows[0] as never;
}
async function balance(id: number): Promise<number> {
  return Number((await query<{ b: string }>("SELECT balance_satang AS b FROM users WHERE id = $1", [id])).rows[0].b);
}

/** An approved withdrawal of `baht` that is open for contributions. */
async function openWithdrawal(baht: number, open = true): Promise<number> {
  await query("UPDATE users SET balance_satang = balance_satang + $2 WHERE id = $1", [withdrawerId, baht * 100]);
  const result = await wd.requestWithdrawal(await merchant(), withdrawerId, baht * 100, actor);
  assert.ok(result.ok, JSON.stringify(result));
  const id = result.withdrawal.id;
  assert.ok((await wd.approveWithdrawal(shop.id, id, actor)).ok);
  if (open) assert.ok((await pool.setPooling(shop.id, id, true, actor)).ok);
  return id;
}

async function pay(userIndex: number, baht: number) {
  return pool.allocatePooledDeposit(await merchant(), users[userIndex], baht * 100);
}

async function status(id: number) {
  return (
    await query<{ status: string; paid_via: string | null }>("SELECT status, paid_via FROM withdrawals WHERE id = $1", [
      id,
    ])
  ).rows[0];
}

before(async () => {
  db = await useTestDatabase();
  ({ query } = await import("@/shared/db"));
  wd = await import("@/features/withdrawals/services/withdrawal.service");
  pool = await import("@/features/withdrawals/services/pooled-payout.service");
  slips = await import("@/features/slips/services/slip.service");
  const { registerUser } = await import("@/features/users");
  shop = await createShop("pool-shop", "2228211233");
  await query(
    "UPDATE merchants SET withdraw_enabled = TRUE, pooled_payout_enabled = TRUE, min_withdraw_satang = 100, min_deposit_satang = 1000 WHERE id = $1",
    [shop.id],
  );
  const make = async (first: string, bank: string, account: string) => {
    const r = await registerUser(shop.id, { firstName: first, lastName: "ทดสอบ", bank, accountNo: account });
    assert.ok(r.ok);
    return r.user.id;
  };
  withdrawerId = await make("ผู้ถอน", "KTB", "9990001111");
  for (let i = 0; i < 6; i++) users.push(await make(`ผู้ฝาก${i}`, "KTB", `100000000${i}`));
  seq = 0;
});

after(async () => db.close());

test("five deposits of 20 fill a withdrawal of 100; each is credited only when the receiver confirms", async () => {
  const id = await openWithdrawal(100);
  const deposits: number[] = [];
  for (let i = 0; i < 5; i++) {
    const target = await pay(i, 20);
    assert.ok(target, `deposit ${i}`);
    assert.equal(target.accountNo, "9990001111");
    deposits.push(target.depositId);
    assert.equal(await balance(users[i]), 0, "not credited before the receiver confirms");
  }
  // Everything is reserved now, a sixth payer finds nothing.
  assert.equal(await pay(5, 20), null);

  for (let i = 0; i < 5; i++) {
    const result = await pool.confirmContribution(shop.id, deposits[i], actor, withdrawerId);
    assert.ok(result.ok);
    assert.equal(result.completed, i === 4);
    assert.equal(await balance(users[i]), 2000);
  }
  assert.deepEqual(await status(id), { status: "paid", paid_via: "pooled" });
  const slip = await slips.getWithdrawalSlip(shop.id, id);
  assert.equal(slip?.amountSatang, 10000);
  assert.match(slip?.memo ?? "", /ผู้ฝาก 5 รายการ/);
});

test("60 + 40 also completes, and an exact fit is preferred", async () => {
  const big = await openWithdrawal(100);
  const small = await openWithdrawal(40);
  const first = await pay(0, 40);
  assert.ok(first);
  // 40 exactly completes the small one, even though the big one is older.
  assert.equal(first.accountNo, "9990001111");
  const rows = await query<{ payout_id: number }>("SELECT payout_id FROM deposits WHERE id = $1", [first.depositId]);
  assert.equal(Number(rows.rows[0].payout_id), small);
  const sixty = await pay(1, 60);
  const forty = await pay(2, 40);
  assert.ok(sixty && forty);
  for (const t of [sixty, forty]) assert.ok((await pool.confirmContribution(shop.id, t.depositId, actor)).ok);
  assert.ok((await pool.confirmContribution(shop.id, first.depositId, actor)).ok);
  assert.equal((await status(big)).status, "paid");
  assert.equal((await status(small)).status, "paid");
});

test("never leaves a remainder below the minimum deposit, and never pays your own withdrawal", async () => {
  const id = await openWithdrawal(25);
  // 20 would leave 5 (< minimum 10) -> not allowed.
  assert.equal(await pay(0, 20), null);
  assert.ok(await pay(0, 15));
  assert.ok(await pay(1, 10));
  // The withdrawer cannot fund their own payout.
  const own = await pool.allocatePooledDeposit(await merchant(), withdrawerId, 1000);
  assert.equal(own, null);
  void id;
});

test("only opened withdrawals and only when the shop enabled pooling", async () => {
  await query("UPDATE deposits SET status = 'cancelled' WHERE payout_id IS NOT NULL AND status = 'pending'");
  const closed = await openWithdrawal(50, false);
  assert.equal(await pay(3, 50), null, "not opened");
  await query("UPDATE merchants SET pooled_payout_enabled = FALSE WHERE id = $1", [shop.id]);
  const denied = await pool.setPooling(shop.id, closed, true, actor);
  assert.deepEqual(denied, { ok: false, error: "pooled_disabled" });
  await query("UPDATE merchants SET pooled_payout_enabled = TRUE WHERE id = $1", [shop.id]);
  assert.ok((await pool.setPooling(shop.id, closed, true, actor)).ok);
  assert.ok(await pay(3, 50));
});

test("only the receiver (or staff) can confirm, and confirming twice credits once", async () => {
  const id = await openWithdrawal(30);
  const before = await balance(users[4]);
  const target = await pay(4, 30);
  assert.ok(target);
  const stranger = await pool.confirmContribution(shop.id, target.depositId, actor, users[0]);
  assert.deepEqual(stranger, { ok: false, error: "not_found" });
  assert.ok((await pool.confirmContribution(shop.id, target.depositId, actor, withdrawerId)).ok);
  const again = await pool.confirmContribution(shop.id, target.depositId, actor, withdrawerId);
  assert.deepEqual(again, { ok: false, error: "invalid_state" });
  assert.equal((await balance(users[4])) - before, 3000);
  assert.equal((await status(id)).status, "paid");
});

test("a lapsed transfer frees its room; a late confirm is refused if the room was taken", async () => {
  const id = await openWithdrawal(50);
  const first = await pay(0, 50);
  assert.ok(first);
  await query("UPDATE deposits SET expires_at = $2 WHERE id = $1", [first.depositId, Date.now() - 1000]);
  const second = await pay(1, 50);
  assert.ok(second, "room freed after the first one lapsed");
  const late = await pool.confirmContribution(shop.id, first.depositId, actor);
  assert.deepEqual(late, { ok: false, error: "over_filled" });
  assert.ok((await pool.confirmContribution(shop.id, second.depositId, actor)).ok);
  assert.equal((await status(id)).status, "paid");
});

test("staff cannot pay or reject over money in flight; partial money makes manual payment settle the rest", async () => {
  const id = await openWithdrawal(100);
  const a = await pay(0, 30);
  assert.ok(a);
  assert.deepEqual(await wd.markWithdrawalPaid(shop.id, id, actor), { ok: false, error: "pooled_pending" });
  assert.deepEqual(await wd.rejectWithdrawal(shop.id, id, "ทดสอบ", actor), { ok: false, error: "pooled_active" });
  assert.deepEqual(await pool.setPooling(shop.id, id, false, actor), { ok: false, error: "pooled_pending" });

  assert.ok((await pool.confirmContribution(shop.id, a.depositId, actor)).ok);
  // Money already received: the withdrawal can no longer be rejected, but staff can settle the rest by hand.
  assert.deepEqual(await wd.rejectWithdrawal(shop.id, id, "ทดสอบ", actor), { ok: false, error: "pooled_active" });
  assert.ok((await pool.setPooling(shop.id, id, false, actor)).ok);
  const paid = await wd.markWithdrawalPaid(shop.id, id, actor, "โอนส่วนที่เหลือ");
  assert.ok(paid.ok);
  assert.match(paid.withdrawal.note ?? "", /ผู้ฝากโอนให้แล้ว ฿30\.00/);
});

test("an outgoing bank message never auto-confirms a withdrawal that is open for contributions", async () => {
  const { processBankEvent } = await import("@/features/bank-events");
  const id = await openWithdrawal(77);
  const result = await processBankEvent(shop.id, shop.receiverId, {
    eventId: `out-${++seq}`,
    text: `บัญชีหลัก(xxx-x-x${shop.accountNo.slice(5, 9)}-x) โอนเงิน 77.00 บาท`,
  });
  assert.notEqual(result.result, "withdrawal_paid");
  assert.equal((await status(id)).status, "approved");
});
