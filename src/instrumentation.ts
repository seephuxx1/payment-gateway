export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startLinePoller } = await import("@/features/line/services/line-poller.service");
    startLinePoller();
  }
}
