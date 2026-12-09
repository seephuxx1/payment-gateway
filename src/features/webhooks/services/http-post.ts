import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import { isPrivateAddress, privateTargetsAllowed, safeLookup } from "@/shared/security/safe-url";

export interface PostResult {
  status: number;
  body: string;
}

/**
 * POST without following redirects, with a hard timeout, a capped response and a DNS lookup that refuses
 * private addresses (see safe-url.ts).
 */
export function postJson(
  url: string,
  headers: Record<string, string>,
  body: string,
  options: { timeoutMs: number; maxResponseBytes: number },
): Promise<PostResult> {
  return new Promise((resolve, reject) => {
    const target = new URL(url);
    // An IP literal never goes through DNS, so the lookup guard cannot see it: check it here.
    const literal = target.hostname.replace(/^\[|\]$/g, "");
    if (!privateTargetsAllowed() && isIP(literal) && isPrivateAddress(literal)) {
      return reject(Object.assign(new Error("blocked_private_address"), { code: "EBLOCKED" }));
    }
    const client = target.protocol === "https:" ? https : http;
    const request = client.request(
      target,
      {
        method: "POST",
        headers: { ...headers, "content-length": String(Buffer.byteLength(body)) },
        lookup: safeLookup as never,
        timeout: options.timeoutMs,
      },
      (response) => {
        const chunks: Buffer[] = [];
        let size = 0;
        response.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size <= options.maxResponseBytes) chunks.push(chunk);
          else response.destroy();
        });
        const finish = () =>
          resolve({ status: response.statusCode ?? 0, body: Buffer.concat(chunks).toString("utf8") });
        response.on("end", finish);
        response.on("close", finish);
        response.on("error", reject);
      },
    );
    request.on("timeout", () => request.destroy(new Error("timeout")));
    request.on("error", reject);
    request.end(body);
  });
}
