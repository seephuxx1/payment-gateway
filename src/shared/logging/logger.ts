type Level = "debug" | "info" | "warn" | "error";
type Fields = Record<string, unknown>;

const ORDER: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };

function threshold(): number {
  const configured = (process.env.LOG_LEVEL ?? "").toLowerCase() as Level;
  return ORDER[configured] ?? ORDER.info;
}

function describeError(error: unknown): Fields {
  if (error instanceof Error) return { error: error.message, stack: error.stack?.split("\n").slice(0, 4).join(" | ") };
  return { error: String(error) };
}

function write(level: Level, scope: string, message: string, fields: Fields = {}): void {
  if (ORDER[level] < threshold()) return;
  const sink = level === "error" ? console.error : level === "warn" ? console.warn : console.log;
  if (process.env.NODE_ENV === "production") {
    // One JSON object per line: easy to ship to any log platform.
    sink(JSON.stringify({ time: new Date().toISOString(), level, scope, message, ...fields }));
  } else {
    const extra = Object.keys(fields).length ? ` ${JSON.stringify(fields)}` : "";
    sink(`[${scope}] ${message}${extra}`);
  }
}

/** Structured logger. Never pass secrets, tokens or full bank messages as fields. */
export const logger = {
  debug: (scope: string, message: string, fields?: Fields) => write("debug", scope, message, fields),
  info: (scope: string, message: string, fields?: Fields) => write("info", scope, message, fields),
  warn: (scope: string, message: string, fields?: Fields) => write("warn", scope, message, fields),
  error: (scope: string, message: string, error?: unknown, fields?: Fields) =>
    write("error", scope, message, { ...(error === undefined ? {} : describeError(error)), ...fields }),
};
