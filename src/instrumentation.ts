export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const [{ checkEnvironment }, { logger }] = await Promise.all([
    import("@/config/env-check"),
    import("@/shared/logging/logger"),
  ]);
  const report = checkEnvironment();
  for (const warning of report.warnings) logger.warn("env", warning);
  if (report.errors.length > 0) {
    for (const problem of report.errors) logger.error("env", problem);
    // A production server without its basics would only fail later in confusing ways.
    if (process.env.NODE_ENV === "production") throw new Error(`Invalid environment: ${report.errors.join("; ")}`);
  }

  const { startLinePoller } = await import("@/features/line/services/line-poller.service");
  startLinePoller();
  const { startWebhookWorker } = await import("@/features/webhooks/services/dispatcher.service");
  startWebhookWorker();
}
