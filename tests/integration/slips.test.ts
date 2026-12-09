import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { useTestDatabase } from "../helpers/db";
import { createShop, type TestShop } from "../helpers/shop";

// The only slip in the system: the transfer slip of a withdrawal, made when it is marked paid, back office only.

let db: Awaited<ReturnType<typeof useTestDatabase>>;
let shop: TestShop;
let other: TestShop;
let query: typeof import("@/shared/db").query;
let slips: typeof import("@/features/slips/services/slip.service");
let wd: typeof import("@/features/withdrawals/services/withdrawal.service");
let processBankEvent: typeof import("@/features/bank-events").processBankEvent;
let PaymentSlip: typeof import("@/features/slips/components/payment-slip").PaymentSlip;
let customerId = 0;
const actor = { type: "member", id: 1, name: "แอดมิน" } as never;

async function merchantRow(id: number) {
  return (await query("SELECT * FROM merchants WHERE id = $1", [id])).rows[0] as never;
}

/** A customer with credit asks to withdraw `baht`. */
async function request(baht: number, fee = 0): Promise<number> {
  await query(
    "UPDATE merchants SET withdraw_enabled = TRUE, min_withdraw_satang = 100, withdraw_fee_fixed_satang = $2 WHERE id = $1",
    [shop.id, fee],
  );
  await query("UPDATE users SET balance_satang = balance_satang + $2 WHERE id = $1", [customerId, baht * 100]);
  const result = await wd.requestWithdrawal(await merchantRow(shop.id), customerId, baht * 100, actor);
  assert.ok(result.ok, JSON.stringify(result));
  return result.withdrawal.id;
}

before(async () => {
  db = await useTestDatabase();
  ({ query } = await import("@/shared/db"));
  slips = await import("@/features/slips/services/slip.service");
  wd = await import("@/features/withdrawals/services/withdrawal.service");
  ({ processBankEvent } = await import("@/features/bank-events"));
  ({ PaymentSlip } = await import("@/features/slips/components/payment-slip"));
  const { registerUser } = await import("@/features/users");
  shop = await createShop("slip-shop", "2228211233");
  other = await createShop("other-shop", "5556667778");
  const user = await registerUser(shop.id, {
    firstName: "สมชาย",
    lastName: "ใจดี",
    bank: "KTB",
    accountNo: "1112223344",
  });
  assert.ok(user.ok);
  customerId = user.user.id;
});

after(async () => db.close());

test("pressing โอนแล้ว stores the slip with the real facts", async () => {
  const id = await request(1000, 500);
  assert.equal(await slips.getWithdrawalSlip(shop.id, id), null, "nothing before the payout is done");
  assert.ok((await wd.approveWithdrawal(shop.id, id, actor)).ok);
  assert.equal((await query("SELECT slip FROM withdrawals WHERE id = $1", [id])).rows[0].slip, null);

  assert.ok((await wd.markWithdrawalPaid(shop.id, id, actor, "สลิปธนาคาร 8841")).ok);
  const stored = (await query("SELECT slip FROM withdrawals WHERE id = $1", [id])).rows[0].slip;
  assert.ok(stored, "the slip is saved by the click itself");
  assert.equal(stored.amountSatang, 100_000 - 500, "the slip shows what was actually transferred");
  assert.equal(stored.feeSatang, 500);
  assert.equal(stored.reference, `WD-${String(id).padStart(6, "0")}`);
  assert.equal(stored.memo, "สลิปธนาคาร 8841");
  assert.equal(stored.to.name, "สมชาย ใจดี");
  assert.equal(stored.to.accountNo, "1112223344");
  assert.equal(stored.title, "ใบสลิปการโอนเงิน");
  assert.match(stored.verifyCode, /^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
});

test("the stored slip is a snapshot: later changes to the customer do not rewrite it, and it is created once", async () => {
  const id = await request(300);
  await wd.markWithdrawalPaid(shop.id, id, actor, null);
  const first = (await slips.getWithdrawalSlip(shop.id, id))!;
  await query("UPDATE users SET first_name = 'เปลี่ยนชื่อ', bank = 'SCB', account_no = '9999999999' WHERE id = $1", [
    customerId,
  ]);
  await query("UPDATE withdrawals SET dest_account_name = 'ถูกแก้ภายหลัง' WHERE id = $1", [id]);
  const again = (await slips.getWithdrawalSlip(shop.id, id))!;
  assert.deepEqual(again, first);
  await slips.storeWithdrawalSlip(shop.id, id);
  assert.deepEqual((await slips.getWithdrawalSlip(shop.id, id))!.verifyCode, first.verifyCode);
  await query("UPDATE users SET first_name = 'สมชาย', bank = 'KTB', account_no = '1112223344' WHERE id = $1", [
    customerId,
  ]);
});

test("only paid withdrawals have a slip: pending, approved, rejected and cancelled do not", async () => {
  const pending = await request(200);
  const approved = await request(200);
  const rejected = await request(200);
  const cancelled = await request(200);
  await wd.approveWithdrawal(shop.id, approved, actor);
  await wd.rejectWithdrawal(shop.id, rejected, "ข้อมูลไม่ตรง", actor);
  await wd.cancelWithdrawal(shop.id, cancelled, actor, customerId);
  for (const id of [pending, approved, rejected, cancelled]) {
    assert.equal(await slips.getWithdrawalSlip(shop.id, id), null, `withdrawal ${id}`);
    assert.equal((await query("SELECT slip FROM withdrawals WHERE id = $1", [id])).rows[0].slip, null);
  }
});

test("a payout confirmed automatically from the bank's outgoing message also gets its slip", async () => {
  const id = await request(500);
  await wd.approveWithdrawal(shop.id, id, actor);
  const text = `บัญชีหลัก(xxx-x-x${shop.accountNo.slice(-4)}-x) ถอน/โอนเงิน 500.00 บาท (โอนเงิน)`;
  const result = await processBankEvent(shop.id, shop.receiverId, {
    eventId: "out-1",
    text,
    recipient: { name: "สมชาย ใจดี", bank: "KTB", accountMask: "x3344" },
    occurredAt: Date.now(),
  });
  assert.equal(result.result, "withdrawal_paid");
  const slip = (await slips.getWithdrawalSlip(shop.id, id))!;
  assert.ok(slip);
  assert.equal(slip.amountSatang, 50_000);
  assert.equal(slip.from.bank, "KBANK", "the account the money left from is known for automatic confirmations");
  assert.equal(slip.from.accountNo, shop.accountNo);
});

test("payouts paid before slips existed get theirs the first time the page asks", async () => {
  const id = await request(250);
  await wd.markWithdrawalPaid(shop.id, id, actor, null);
  await query("UPDATE withdrawals SET slip = NULL WHERE id = $1", [id]);
  assert.ok(await slips.getWithdrawalSlip(shop.id, id));
  assert.ok((await query("SELECT slip FROM withdrawals WHERE id = $1", [id])).rows[0].slip);
});

test("another shop cannot read a slip", async () => {
  const id = await request(150);
  await wd.markWithdrawalPaid(shop.id, id, actor, null);
  assert.equal(await slips.getWithdrawalSlip(other.id, id), null);
});

test("customers have no way to see it: no public or customer-side slip function exists", () => {
  assert.deepEqual(
    Object.keys(slips).filter((name) => /token|customer|issue|revoke/i.test(name)),
    [],
  );
});

test("the slip prints only the last four digits of an account and the amount in words", async () => {
  const id = await request(1500);
  await wd.markWithdrawalPaid(shop.id, id, actor, null);
  const slip = (await slips.getWithdrawalSlip(shop.id, id))!;
  const html = renderToStaticMarkup(createElement(PaymentSlip, { data: slip }));
  assert.ok(html.includes("xxx-x-x3344-x"));
  assert.ok(!html.includes("1112223344"));
  assert.ok(html.includes("หนึ่งพันห้าร้อยบาทถ้วน"));
  assert.ok(html.includes("โอนสำเร็จ"));
});

test("the verification code is bound to the amount and time", () => {
  const base = { merchantId: 1, withdrawalId: 5, netSatang: 100_000, paidAt: 1_700_000_000_000 };
  const code = slips.verifyCodeFor(base);
  assert.equal(slips.verifyCodeFor(base), code);
  assert.notEqual(slips.verifyCodeFor({ ...base, netSatang: 100_001 }), code);
  assert.notEqual(slips.verifyCodeFor({ ...base, paidAt: base.paidAt + 1 }), code);
});
