import { PaymentGateway } from "./payment-gateway.mjs";

const gateway = new PaymentGateway({
  baseUrl: process.env.GATEWAY_URL ?? "http://localhost:3000",
  apiKey: process.env.GATEWAY_TEST_KEY,
});

const user = await gateway.createUser({
  firstName: "สมชาย",
  lastName: "ใจดี",
  bank: "KTB",
  accountNo: String(Math.floor(1e9 + Math.random() * 9e9)),
});
const deposit = await gateway.createDeposit({ userId: user.id, amountBaht: 100, externalRef: `ORDER-${Date.now()}` });
console.log("โอนมาที่", deposit.payTo, "ยอด", deposit.payAmount);

if (gateway.isTestKey) {
  await gateway.sandbox.payDeposit(deposit.id);
  console.log("สถานะ:", (await gateway.getDeposit(deposit.id)).status);
}
