import { createHmac } from "node:crypto";

type Handler = (request: Request, context: { params: Promise<{ id: string }> }) => Promise<Response> | Response;

export interface ApiResult {
  status: number;
  json: any;
  headers: Headers;
}

export interface CallOptions {
  key?: string | null;
  body?: unknown;
  raw?: string;
  headers?: Record<string, string>;
  id?: string;
}

/** Calls a route handler directly, exactly as Next.js would, without starting a server. */
export async function call(
  handler: Handler,
  method: string,
  url: string,
  options: CallOptions = {},
): Promise<ApiResult> {
  const headers: Record<string, string> = { ...options.headers };
  if (options.key !== null && options.key !== undefined) headers.authorization = `Bearer ${options.key}`;
  const payload = options.raw ?? (options.body === undefined ? undefined : JSON.stringify(options.body));
  if (payload !== undefined && !headers["content-type"]) headers["content-type"] = "application/json";
  const response = await handler(new Request(`http://test.local${url}`, { method, headers, body: payload }), {
    params: Promise.resolve({ id: options.id ?? "" }),
  });
  const text = await response.text();
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* non-JSON body */
  }
  return { status: response.status, json, headers: response.headers };
}

export const sign = (raw: string, secret: string) => createHmac("sha256", secret).update(raw).digest("hex");

/** KBANK-style notification text for an incoming transfer to the account ending in the given digits. */
export const bankText = (accountNo: string, amount: string) =>
  `บัญชีหลัก(xxx-x-x${accountNo.slice(-4)}-x) ฝาก/รับเงิน ${amount} บาท (รับโอนเงิน)`;
