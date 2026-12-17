import { createHmac, timingSafeEqual } from "node:crypto";

export class GatewayError extends Error {
  constructor(status, body) {
    super(body?.error ?? `HTTP ${status}`);
    this.status = status;
    this.body = body;
  }
}

export class PaymentGateway {
  constructor({ baseUrl, apiKey, fetchImpl = fetch }) {
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.apiKey = apiKey;
    this.fetch = fetchImpl;
    this.sandbox = new Sandbox(this);
  }

  get isTestKey() {
    return this.apiKey.startsWith("pgk_test_");
  }

  async request(method, path, body) {
    const res = await this.fetch(this.baseUrl + path, {
      method,
      headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new GatewayError(res.status, json);
    return json;
  }

  createUser({ firstName, lastName, bank, accountNo }) {
    return this.request("POST", "/api/users", { firstName, lastName, bank, accountNo });
  }
  getUser(id) {
    return this.request("GET", `/api/users/${id}`);
  }
  findUser(bank, accountNo) {
    return this.request(
      "GET",
      `/api/users?bank=${encodeURIComponent(bank)}&accountNo=${encodeURIComponent(accountNo)}`,
    );
  }

  createDeposit({ userId, amountBaht, externalRef, callbackUrl, returnUrl, receiverId }) {
    return this.request("POST", "/api/deposits", {
      userId,
      amountBaht,
      externalRef,
      callbackUrl,
      returnUrl,
      receiverId,
    });
  }
  getDeposit(id) {
    return this.request("GET", `/api/deposits/${id}`);
  }
  getDepositByRef(externalRef) {
    return this.request("GET", `/api/deposits?externalRef=${encodeURIComponent(externalRef)}`);
  }
  cancelDeposit(id) {
    return this.request("POST", `/api/deposits/${id}/cancel`);
  }

  createWithdrawal({ userId, amountBaht, externalRef }) {
    return this.request("POST", "/api/withdrawals", { userId, amountBaht, externalRef });
  }
  getWithdrawal(id) {
    return this.request("GET", `/api/withdrawals/${id}`);
  }
  cancelWithdrawal(id) {
    return this.request("POST", `/api/withdrawals/${id}/cancel`);
  }
}

/** Only works with a test key (pgk_test_…): pretends money moved so you can try the whole flow. */
class Sandbox {
  constructor(gateway) {
    this.gateway = gateway;
  }
  payDeposit(id) {
    return this.gateway.request("POST", `/api/sandbox/deposits/${id}/pay`);
  }
  creditUser(id, amountBaht) {
    return this.gateway.request("POST", `/api/sandbox/users/${id}/credit`, { amountBaht });
  }
  approveWithdrawal(id) {
    return this.gateway.request("POST", `/api/sandbox/withdrawals/${id}/approve`);
  }
  payWithdrawal(id) {
    return this.gateway.request("POST", `/api/sandbox/withdrawals/${id}/pay`);
  }
  rejectWithdrawal(id, reason) {
    return this.gateway.request("POST", `/api/sandbox/withdrawals/${id}/reject`, { reason });
  }
}

/**
 * Checks a webhook. Pass the raw request body (before JSON.parse), the x-signature header and the endpoint's secret.
 * Returns the parsed event, or null when the signature does not match.
 */
export function verifyWebhook(rawBody, signature, secret) {
  if (!signature) return null;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return JSON.parse(rawBody);
}
