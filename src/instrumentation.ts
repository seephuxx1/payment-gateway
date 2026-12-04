export async function register() {
  // ตัวอ่านเงินเข้าจาก LINE รันในโปรเซสเดียวกับเว็บ (Node เท่านั้น) — ปิดได้ด้วย LINE_POLLER=off
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startLinePoller } = await import("./lib/line-poller");
    startLinePoller();
  }
}
