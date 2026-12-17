import assert from "node:assert/strict";
import test from "node:test";
import { checkEnvironment } from "@/config/env-check";

const base = {
  DATABASE_URL: "postgres://x",
  SESSION_SECRET: "s".repeat(40),
  DATA_ENCRYPTION_KEY: "k".repeat(40),
  TRUSTED_PROXY_HOPS: "1",
};

test("a complete production environment is clean", () => {
  assert.deepEqual(checkEnvironment({ ...base, NODE_ENV: "production" } as NodeJS.ProcessEnv), {
    errors: [],
    warnings: [],
  });
});

test("missing basics are errors", () => {
  const report = checkEnvironment({ NODE_ENV: "production" } as NodeJS.ProcessEnv);
  assert.equal(report.errors.length, 2);
});

test("weak or risky production settings are warnings, not errors", () => {
  const report = checkEnvironment({
    DATABASE_URL: "postgres://x",
    SESSION_SECRET: "short",
    WEBHOOK_ALLOW_PRIVATE: "true",
    LINE_POLLER: "off",
    NODE_ENV: "production",
  } as NodeJS.ProcessEnv);
  assert.equal(report.errors.length, 0);
  assert.equal(report.warnings.length, 5);
});
