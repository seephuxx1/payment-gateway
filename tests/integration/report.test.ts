import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import { useTestDatabase } from "../helpers/db";
import { createShop, type TestShop } from "../helpers/shop";

let db: Awaited<ReturnType<typeof useTestDatabase>>;
let shop: TestShop;
let other: TestShop;
let query: typeof import("@/shared/db").query;
let reports: typeof import("@/features/reports/services/report.service");
let userId = 0;
let userB = 0;

const NOW = Date.parse("2026-12-10T15:00:00+07:00");
const at = (day: string, time = "12:00:00") => Date.parse(`${day}T${time}+07:00`);

async function deposit(
  who: number,
  amount: number,
  paidAt: number,
  matchKey: string | null = null,
  fee = 0,
  merchant = shop.id,
) {
  await query(
    `INSERT INTO deposits (merchant_id, user_id, base_satang, amount_satang, status, created_at, expires_at, paid_at,
                           match_key, platform_fee_satang, receiver_id)
     VALUES ($1, $2, $3, $3, 'paid', $4::bigint, $4::bigint + 900000, $4::bigint + 120000, $5, $6, $7)`,
    [merchant, who, amount, paidAt, matchKey, fee, merchant === shop.id ? shop.receiverId : null],
  );
}
async function withdrawal(who: number, gross: number, fee: number, paidAt: number, via = "manual") {
  await query(
    `INSERT INTO withdrawals (merchant_id, user_id, amount_satang, fee_satang, net_satang, status, dest_bank,
                              dest_account_no, dest_account_name, requested_at, decided_at, paid_at, paid_via)
     VALUES ($1, $2, $3::bigint, $4::bigint, $3::bigint - $4::bigint, 'paid', 'KTB', '111', 'x', $5::bigint - 600000,
             $5::bigint - 300000, $5::bigint, $6)`,
    [shop.id, who, gross, fee, paidAt, via],
  );
}
async function adjust(who: number, delta: number, createdAt: number) {
  await query(
    "INSERT INTO ledger (merchant_id, user_id, delta_satang, reason, created_at) VALUES ($1, $2, $3, 'adjustment', $4)",
    [shop.id, who, delta, createdAt],
  );
}

before(async () => {
  db = await useTestDatabase();
  ({ query } = await import("@/shared/db"));
  reports = await import("@/features/reports/services/report.service");
  const { registerUser } = await import("@/features/users");
  shop = await createShop("report-shop", "2228211233");
  other = await createShop("other-report", "5556667778");
  const a = await registerUser(shop.id, { firstName: "สมชาย", lastName: "ใจดี", bank: "KTB", accountNo: "1112223344" });
  const b = await registerUser(shop.id, { firstName: "สมหญิง", lastName: "รักดี", bank: "KTB", accountNo: "5556667788" });
  const c = await registerUser(other.id, {
    firstName: "คนอื่น",
    lastName: "ร้านอื่น",
    bank: "KTB",
    accountNo: "9998887776",
  });
  assert.ok(a.ok && b.ok && c.ok);
  userId = a.user.id;
  userB = b.user.id;

  // 9 Dec: deposits 1,000 (fee 20) + 500 (direct), withdrawal 600 gross with fee 10, credit removed 100, given 30
  await deposit(userId, 100_000, at("2026-12-09", "10:00:00"), null, 2_000);
  await deposit(userB, 50_000, at("2026-12-09", "23:30:00"), "direct", 1_000);
  await withdrawal(userId, 60_000, 1_000, at("2026-12-09", "18:00:00"), "auto");
  await adjust(userId, -10_000, at("2026-12-09", "20:00:00"));
  await adjust(userB, 3_000, at("2026-12-09", "21:00:00"));
  // 10 Dec (today): deposit 300
  await deposit(userB, 30_000, at("2026-12-10", "09:00:00"), "u2");
  // Another shop's money must never leak in.
  await deposit(c.user.id, 9_999_900, at("2026-12-09", "11:00:00"), null, 0, other.id);
});

after(async () => db.close());

test("ranges are whole Bangkok days and the default is the last 7 days", () => {
  const today = reports.parseRange({ range: "today" }, NOW);
  assert.equal(today.from, at("2026-12-10", "00:00:00"));
  assert.equal(today.to, at("2026-12-11", "00:00:00"));
  const week = reports.parseRange({}, NOW);
  assert.equal(week.key, "7d");
  assert.equal(week.from, at("2026-12-04", "00:00:00"));
  const month = reports.parseRange({ range: "lastmonth" }, NOW);
  assert.equal(month.from, at("2026-11-01", "00:00:00"));
  assert.equal(month.to, at("2026-12-01", "00:00:00"));
  const custom = reports.parseRange({ range: "custom", from: "2026-12-01", to: "2026-12-03" }, NOW);
  assert.equal(custom.to - custom.from, 3 * 86_400_000);
  assert.equal(reports.parseRange({ range: "custom", from: "bad", to: "x" }, NOW).key, "7d");
});

test("totals, cash and profit add up for a day", async () => {
  const range = reports.parseRange({ range: "custom", from: "2026-12-09", to: "2026-12-09" }, NOW);
  const report = await reports.getReport(shop.id, range, NOW);
  const t = report.totals;
  assert.equal(t.deposits, 150_000);
  assert.equal(t.depositCount, 2);
  assert.equal(t.withdrawalsGross, 60_000);
  assert.equal(t.withdrawalsNet, 59_000);
  assert.equal(t.withdrawalFees, 1_000);
  assert.equal(t.platformFees, 3_000);
  assert.equal(t.creditRemoved, 10_000);
  assert.equal(t.creditGiven, 3_000);
  assert.equal(reports.netCash(t), 150_000 - 59_000);
  // fees 1,000 + credit removed 10,000 - credit given 3,000 - platform fees 3,000
  assert.equal(reports.estimatedProfit(t), 5_000);
  assert.equal(report.days.length, 1);
  assert.equal(report.days[0].day, "2026-12-09");
});

test("a day boundary follows Bangkok time and the shop's data stays separate", async () => {
  const week = await reports.getReport(shop.id, reports.parseRange({ range: "7d" }, NOW), NOW);
  assert.equal(week.days.length, 7);
  const byDay = Object.fromEntries(week.days.map((d) => [d.day, d.deposits]));
  assert.equal(byDay["2026-12-09"], 150_000);
  assert.equal(byDay["2026-12-10"], 30_000);
  assert.equal(week.totals.deposits, 180_000, "the other shop's 99,999 baht is not counted");
});

test("the previous period is the same length right before", async () => {
  const report = await reports.getReport(shop.id, reports.parseRange({ range: "today" }, NOW), NOW);
  assert.equal(report.totals.deposits, 30_000);
  assert.equal(report.previous.deposits, 150_000);
});

test("deposit and withdrawal details", async () => {
  const report = await reports.getReport(shop.id, reports.parseRange({ range: "7d" }, NOW), NOW);
  const methods = Object.fromEntries(report.deposits.byMethod.map((m) => [m.label, m.amount]));
  assert.equal(methods["ตรงยอดสตางค์"], 100_000);
  assert.equal(methods["โอนตรงจากบัญชีลูกค้า"], 50_000);
  assert.equal(methods["ตรวจผู้โอน"], 30_000);
  assert.equal(report.deposits.maxSatang, 100_000);
  assert.equal(report.deposits.avgMinutesToPay, 2, "direct deposits are left out of the pay time");
  assert.equal(report.deposits.byHour[10].amount, 100_000);
  assert.equal(report.deposits.byHour[9].amount, 30_000);
  assert.equal(report.withdrawals.paidAuto, 1);
  assert.equal(report.withdrawals.avgMinutesToDecide, 5);
  assert.equal(report.withdrawals.avgMinutesToPay, 10);
  assert.equal(report.customers.topDepositors[0].name, "สมชาย ใจดี");
  assert.equal(report.customers.topWithdrawers[0].amount, 59_000);
  assert.equal(report.customers.activeDepositors, 2);
});

test("a customer who took out more than they put in is listed", async () => {
  const report = await reports.getReport(shop.id, reports.parseRange({ range: "7d" }, NOW), NOW);
  // สมหญิง put in 800 (500 + 300); taking out 900 is an outflow of 100.
  await withdrawal(userB, 90_000, 0, at("2026-12-10", "10:00:00"));
  const again = await reports.getReport(shop.id, reports.parseRange({ range: "7d" }, NOW), NOW);
  assert.deepEqual(report.customers.netOutflow, []);
  assert.equal(again.customers.netOutflow[0].name, "สมหญิง รักดี");
  assert.equal(again.customers.netOutflow[0].amount, 10_000);
});
