import { LINE_POLLER_BUILD } from "@/config/constants";
import { query } from "@/shared/db";

const DB_TIMEOUT_MS = 3_000;
const startedAt = Date.now();

/** Liveness + database check for load balancers and container health checks. Public and secret-free. */
export async function GET() {
  let db: "up" | "down" = "down";
  try {
    await Promise.race([
      query("SELECT 1"),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), DB_TIMEOUT_MS)),
    ]);
    db = "up";
  } catch {
    db = "down";
  }

  const healthy = db === "up";
  return Response.json(
    {
      status: healthy ? "ok" : "degraded",
      db,
      build: LINE_POLLER_BUILD,
      uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
    },
    { status: healthy ? 200 : 503, headers: { "cache-control": "no-store" } },
  );
}
