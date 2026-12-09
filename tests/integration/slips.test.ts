import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { useTestDatabase } from "../helpers/db";
import { createShop, type TestShop } from "../helpers/shop";

let db: Awaited<ReturnType<typeof useTestDatabase>>;
let shop: TestShop;
let other: TestShop;
let query: typeof import("@/shared/db").query;
let slips: typeof import("@/features/slips/services/slip.service");
let PaymentSlip: typeof import("@/features/slips/components/payment-slip").PaymentSlip;
let userId = 0;

async function deposit(status: string, token: string, ref: string | null = null, amount = 150_000): Promise<number> {
  const now = Date.now();
  const { rows } = await query(
    `INSERT INTO deposits (merchant_id, receiver_id, user_id, base_satang, amount_satang, status, created_at, expires_at, paid_at, checkout_token, external_ref)
     VALUES ($1, $2, $3, $4, $4, $5, $6, $6, $7, $8, $9) RETURNING id`,
    [shop.id, shop.receiverId, userId, amount, status, now - 60_000, status === "paid" ? now : null, token, ref],
  );
  return rows[0].id as number;
}

before(async () => {
  db = await useTestDatabase();
  ({ query } = await import("@/shared/db"));
  slips = await import("@/features/slips/services/slip.service");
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
  userId = user.user.id;
});

after(async () => db.close());

test("a paid deposit has a slip with the real facts; an unpaid one has none", async () => {
  const paidId = await deposit("paid", "paidtoken0123456789", "ORD-7");
  const slip = await slips.getSlipForDeposit(shop.id, paidId);
  assert.ok(slip);
  assert.equal(slip.amountSatang, 150_000);
  assert.equal(slip.from.name, "สมชาย ใจดี");
  assert.equal(slip.to.accountNo, "2228211233");
  assert.equal(slip.memo, "อ้างอิง ORD-7");
  assert.match(slip.verifyCode, /^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);

  const pendingId = await deposit("pending", "pendingtoken012345");
  assert.equal(await slips.getSlipForDeposit(shop.id, pendingId), null);
  assert.equal(await slips.getSlipByToken("pendingtoken012345"), null);
});

test("the public link works by token only for paid deposits and rejects malformed tokens", async () => {
  assert.ok(await slips.getSlipByToken("paidtoken0123456789"));
  for (const bad of ["", "x", "../etc/passwd", "a b c d e f g h i j", "' OR 1=1 --"]) {
    assert.equal(await slips.getSlipByToken(bad), null, bad);
  }
});

test("another shop cannot fetch a slip by deposit id", async () => {
  const id = await deposit("paid", "isolation0123456789");
  assert.equal(await slips.getSlipForDeposit(other.id, id), null);
});

test("slip modes: auto shows every paid slip, manual only issued ones, off none", async () => {
  const id = await deposit("paid", "modetoken0123456789");
  const setMode = (mode: string) => query("UPDATE merchants SET slip_mode = $2 WHERE id = $1", [shop.id, mode]);
  const asCustomer = () => slips.getSlipForCustomer(shop.id, userId, id);
  const byLink = () => slips.getSlipByToken("modetoken0123456789");

  await setMode("auto");
  assert.ok(await asCustomer());
  assert.ok(await byLink());

  await setMode("manual");
  assert.equal(await asCustomer(), null, "not issued yet");
  assert.equal(await byLink(), null);
  assert.deepEqual(await slips.issueSlip(shop.id, id, "ค่าสินค้า"), { ok: true });
  const issued = await asCustomer();
  assert.ok(issued);
  assert.equal(issued.memo, "ค่าสินค้า");
  assert.ok(await byLink());
  await slips.revokeSlip(shop.id, id);
  assert.equal(await asCustomer(), null, "withdrawn again");

  await setMode("off");
  assert.equal(await asCustomer(), null);
  assert.equal(await byLink(), null);
  assert.deepEqual(await slips.issueSlip(shop.id, id, null), { ok: false, error: "wrong_mode" });
  assert.equal((await slips.getStaffSlip(shop.id, id))?.visibleToCustomer, false);
  await setMode("auto");
});

test("a customer only gets their own slip, and every paid deposit gets a link token on demand", async () => {
  const { registerUser } = await import("@/features/users");
  const stranger = await registerUser(shop.id, {
    firstName: "คนอื่น",
    lastName: "ทดสอบ",
    bank: "KTB",
    accountNo: "9998887776",
  });
  assert.ok(stranger.ok);
  const id = await deposit("paid", "owntoken0123456789");
  assert.equal(await slips.getSlipForCustomer(shop.id, stranger.user.id, id), null);

  // A deposit made without a checkout token (e.g. a direct transfer) still gets one when its slip is first built.
  await query("UPDATE deposits SET checkout_token = NULL WHERE id = $1", [id]);
  const slip = await slips.getSlipForCustomer(shop.id, userId, id);
  assert.ok(slip && slip.token.length >= 10);
  assert.ok(await slips.getSlipByToken(slip.token));
});

test("the verification code is bound to the amount and time", async () => {
  const base = { merchantId: 1, depositId: 5, amountSatang: 100_000, paidAt: 1_700_000_000_000 };
  const code = slips.verifyCodeFor(base);
  assert.equal(slips.verifyCodeFor(base), code);
  assert.notEqual(slips.verifyCodeFor({ ...base, amountSatang: 100_001 }), code);
  assert.notEqual(slips.verifyCodeFor({ ...base, paidAt: base.paidAt + 1 }), code);
});

test("the slip prints only the last four digits of an account and marks samples", async () => {
  const id = await deposit("paid", "render0123456789ab");
  const slip = (await slips.getSlipForDeposit(shop.id, id))!;
  const real = renderToStaticMarkup(createElement(PaymentSlip, { data: slip }));
  assert.ok(real.includes("xxx-x-x3344-x"));
  assert.ok(!real.includes("1112223344") && !real.includes("2228211233"));
  assert.ok(real.includes("หนึ่งพันห้าร้อยบาทถ้วน"));
  assert.ok(!real.includes("ตัวอย่าง"));
  const sample = renderToStaticMarkup(createElement(PaymentSlip, { data: slip, sample: true }));
  assert.ok(sample.includes("ตัวอย่าง") && sample.includes("ไม่ใช่หลักฐานการชำระเงินจริง"));
});
