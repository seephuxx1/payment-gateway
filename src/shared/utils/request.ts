const DEFAULT_MAX_BYTES = 16 * 1024;
const ID_PATTERN = /^[1-9]\d{0,14}$/;

/** A positive integer id from a path segment or JSON field; anything else (1e3, 0x10, " 5", huge) is rejected. */
export function parseId(value: unknown): number | null {
  const text = typeof value === "number" && Number.isSafeInteger(value) ? String(value) : value;
  return typeof text === "string" && ID_PATTERN.test(text) ? Number(text) : null;
}

export type JsonBody<T> =
  { ok: true; value: T } | { ok: false; status: 400 | 413; error: "invalid_json" | "payload_too_large" };

/** Reads a JSON object body with a size cap, so a client cannot make the server buffer an enormous request. */
export async function readJsonBody<T = Record<string, unknown>>(
  request: Request,
  maxBytes = DEFAULT_MAX_BYTES,
): Promise<JsonBody<T>> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) return { ok: false, status: 413, error: "payload_too_large" };
  const text = await request.text().catch(() => null);
  if (text === null) return { ok: false, status: 400, error: "invalid_json" };
  if (Buffer.byteLength(text) > maxBytes) return { ok: false, status: 413, error: "payload_too_large" };
  try {
    const value = JSON.parse(text);
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      return { ok: false, status: 400, error: "invalid_json" };
    }
    return { ok: true, value: value as T };
  } catch {
    return { ok: false, status: 400, error: "invalid_json" };
  }
}

export function jsonError(body: { error: string }, status: number): Response {
  return Response.json(body, { status });
}
