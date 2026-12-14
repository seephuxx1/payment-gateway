import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import { useTestDatabase } from "../helpers/db";
import { createShop, type TestShop } from "../helpers/shop";

// Credit added by staff from a slip the customer sent through chat.

let db: Awaited<ReturnType<typeof useTestDatabase>>;
let shop: TestShop;
let other: TestShop;
let query: typeof import("@/shared/db").query;
let slip: typeof import("@/features/deposits/services/slip-credit.service");
let userId = 0;
let strangerId = 0;
const actor = { type: "member", id: 1, name: "แอดมิน" } as never;

/** A tiny but valid-looking PNG; `salt` makes each picture different. */
function png(salt: number, size = 64): Uint8Array {
  const bytes = new Uint8Array(size);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  bytes[20] = salt;
  return bytes;
}
async function balance(id: number) {
  return Number((await query<{ b: string }>("SELECT balance_satang AS b FROM users WHERE id = $1", [id])).rows[0].b);
}

before(async () => {
  db = await useTestDatabase();
  ({ query } = await import("@/shared/db"));
  slip = await import("@/features/deposits/services/slip-credit.service");
  const { registerUser } = await import("@/features/users");
  shop = await createShop("slip-credit", "2228211233");
  other = await createShop("slip-other", "5556667778");
  const a = await registerUser(shop.id, { firstName: "สมชาย", lastName: "ใจดี", bank: "KTB", accountNo: "1112223344" });
  const b = await registerUser(other.id, {
    firstName: "คนอื่น",
    lastName: "ร้านอื่น",
    bank: "KTB",
    accountNo: "9998887776",
  });
  assert.ok(a.ok && b.ok);
  userId = a.user.id;
  strangerId = b.user.id;
  await query("UPDATE merchants SET fee_bps = 100 WHERE id = $1", [shop.id]);
});

after(async () => db.close());

test("only real picture files are accepted, judged by their bytes", () => {
  assert.equal(slip.detectImageType(png(1)), "image/png");
  assert.equal(slip.detectImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0])), "image/jpeg");
  const webp = new Uint8Array(16);
  webp.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
  assert.equal(slip.detectImageType(webp), "image/webp");
  assert.equal(slip.detectImageType(new TextEncoder().encode("<svg onload=alert(1)>")), null);
  assert.equal(slip.detectImageType(new TextEncoder().encode("%PDF-1.7")), null);
});

test("adds the credit, records a paid deposit, the ledger line and keeps the picture", async () => {
  const result = await slip.creditFromSlip({
    merchantId: shop.id,
    userId,
    amountSatang: 150_075,
    image: png(1),
    note: "โอนจากบัญชีแม่ KBANK",
    actor,
  });
  assert.ok(result.ok, JSON.stringify(result));
  assert.equal(result.balanceSatang, 150_075);
  assert.equal(await balance(userId), 150_075);
  assert.equal(result.deposit.status, "paid");
  assert.equal(result.deposit.match_key, "slip");
  assert.equal(Number(result.deposit.amount_satang), 150_075);
  assert.equal(Number(result.deposit.platform_fee_satang), 1_501, "the shop's platform fee rule still applies");

  const ledger = (
    await query<{ delta_satang: string; note: string; actor: string; reason: string }>(
      "SELECT delta_satang, note, actor, reason FROM ledger WHERE deposit_id = $1",
      [result.deposit.id],
    )
  ).rows;
  assert.equal(ledger.length, 1);
  assert.equal(ledger[0].reason, "deposit");
  assert.equal(Number(ledger[0].delta_satang), 150_075);
  assert.match(ledger[0].note, /เติมจากสลิป · โอนจากบัญชีแม่ KBANK/);
  assert.equal(ledger[0].actor, "แอดมิน");

  const saved = await slip.getSlipImage(shop.id, result.deposit.id);
  assert.equal(saved?.mime, "image/png");
  assert.deepEqual(new Uint8Array(saved!.image), png(1));
  assert.equal(await slip.getSlipNote(shop.id, result.deposit.id), "โอนจากบัญชีแม่ KBANK");
  assert.equal(await slip.getSlipImage(other.id, result.deposit.id), null, "another shop cannot read it");
});

test("the same picture can never add credit twice", async () => {
  const again = await slip.creditFromSlip({
    merchantId: shop.id,
    userId,
    amountSatang: 150_075,
    image: png(1),
    note: null,
    actor,
  });
  assert.equal(again.ok, false);
  assert.equal(!again.ok && again.error, "duplicate_slip");
  assert.ok(!again.ok && again.existingDepositId);
  assert.equal(await balance(userId), 150_075);
});

test("bad amounts, bad files, other shops' customers and blocked customers are refused", async () => {
  const base = { merchantId: shop.id, userId, note: null, actor };
  const refuse = async (extra: object, error: string) => {
    const result = await slip.creditFromSlip({ ...base, amountSatang: 1000, image: png(9), ...extra });
    assert.equal(!result.ok && result.error, error);
  };
  await refuse({ amountSatang: 0 }, "invalid_amount");
  await refuse({ amountSatang: -500 }, "invalid_amount");
  await refuse({ amountSatang: 10.5 }, "invalid_amount");
  await refuse({ amountSatang: 2_000_000_000 }, "invalid_amount");
  await refuse({ image: new TextEncoder().encode("not a picture") }, "invalid_image");
  await refuse({ image: png(9, slip.MAX_SLIP_BYTES + 1) }, "too_large");
  await refuse({ userId: strangerId }, "not_found");
  await query("UPDATE users SET blocked_at = $2 WHERE id = $1", [userId, Date.now()]);
  await refuse({}, "customer_blocked");
  await query("UPDATE users SET blocked_at = NULL WHERE id = $1", [userId]);
  assert.equal(await balance(userId), 150_075, "nothing was added by any refused attempt");
  assert.equal(await balance(strangerId), 0);
});

test("it counts as a deposit in the reports and the payment list", async () => {
  const reports = await import("@/features/reports/services/report.service");
  const range = reports.parseRange({ range: "today" }, Date.now());
  const report = await reports.getReport(shop.id, range, Date.now());
  assert.equal(report.totals.deposits, 150_075);
  assert.deepEqual(
    report.deposits.byMethod.map((m) => [m.label, m.amount]),
    [["เติมจากสลิป (LINE)", 150_075]],
  );
  const { listPayments } = await import("@/features/payments");
  const list = await listPayments(shop.id, { q: "", status: "all", method: "slip", from: "", to: "", page: 1 });
  assert.equal(list.total, 1);
  const sender = await listPayments(shop.id, { q: "", status: "all", method: "sender", from: "", to: "", page: 1 });
  assert.equal(sender.total, 0, "slip credit is not counted as 'checked sender'");
});
