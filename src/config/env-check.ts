export interface EnvReport {
  errors: string[];
  warnings: string[];
}

const MIN_SECRET_LENGTH = 32;

/** Looks at the process environment once at start-up. Errors stop a production boot; warnings are logged. */
export function checkEnvironment(source: NodeJS.ProcessEnv = process.env): EnvReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const production = source.NODE_ENV === "production";

  if (!source.DATABASE_URL) errors.push("DATABASE_URL is not set");
  if (!source.SESSION_SECRET) errors.push("SESSION_SECRET is not set");
  else if (production && source.SESSION_SECRET.length < MIN_SECRET_LENGTH) {
    warnings.push(`SESSION_SECRET is shorter than ${MIN_SECRET_LENGTH} characters; use a long random value`);
  }

  if (production && !source.DATA_ENCRYPTION_KEY) {
    warnings.push(
      "DATA_ENCRYPTION_KEY is not set; stored bank sessions are encrypted with a key derived from SESSION_SECRET",
    );
  } else if (production && source.DATA_ENCRYPTION_KEY && source.DATA_ENCRYPTION_KEY.length < MIN_SECRET_LENGTH) {
    warnings.push(`DATA_ENCRYPTION_KEY is shorter than ${MIN_SECRET_LENGTH} characters`);
  }
  if (production && source.WEBHOOK_ALLOW_PRIVATE === "true") {
    warnings.push("WEBHOOK_ALLOW_PRIVATE=true lets webhooks call internal addresses; use it for testing only");
  }
  if (source.LINE_POLLER === "off")
    warnings.push("LINE_POLLER=off: incoming bank messages are not being read on this server");

  return { errors, warnings };
}
