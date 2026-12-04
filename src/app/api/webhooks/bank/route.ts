import { verifyWebhookSignature } from "@/lib/auth";
import { processBankEvent } from "@/lib/services";

// POST /api/webhooks/bank — มือถือ/ตัวดักแจ้งเตือนส่งข้อความเงินเข้ามาที่นี่
// body: { "eventId": "<id ไม่ซ้ำต่อข้อความ>", "text": "บัญชีหลัก(xxx-x-x1123-x) ฝาก/รับเงิน 100.37 บาท (รับโอนเงิน)" }
// header: x-signature = hex(HMAC-SHA256(rawBody, BANK_WEBHOOK_SECRET))
// บัญชีรับเงินที่คาดหวังอ่านจากหน้า "ตั้งค่า" ในหลังบ้าน
export async function POST(request: Request) {
  const raw = await request.text();
  if (!verifyWebhookSignature(raw, request.headers.get("x-signature"))) {
    return Response.json({ error: "bad_signature" }, { status: 401 });
  }

  let body: { eventId?: unknown; text?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }
  if (
    typeof body.eventId !== "string" ||
    !body.eventId ||
    body.eventId.length > 200 ||
    typeof body.text !== "string" ||
    body.text.length > 1000
  ) {
    return Response.json({ error: "invalid_payload" }, { status: 400 });
  }

  return Response.json(await processBankEvent({ eventId: body.eventId, text: body.text }));
}
