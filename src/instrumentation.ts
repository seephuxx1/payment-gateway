export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startLinePoller } = await import("@/features/line/services/line-poller.service");
    startLinePoller();
    const { startWebhookWorker } = await import("@/features/webhooks/services/dispatcher.service");
    startWebhookWorker();
  }
}
