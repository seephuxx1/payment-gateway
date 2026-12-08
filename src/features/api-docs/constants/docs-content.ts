export const BASE = "https://YOUR_GATEWAY_DOMAIN";

export interface Field {
  name: string;
  type: string;
  required?: boolean;
  text: string;
}

export interface EndpointDoc {
  id: string;
  method: "GET" | "POST";
  path: string;
  title: string;
  text: string;
  params?: Field[];
  request: string;
  response: string;
  status: string;
  errors: [string, string, string][];
}

export const TOC: [string, string][] = [
  ["overview", "ภาพรวม"],
  ["quickstart", "เริ่มต้นใช้งาน"],
  ["auth", "การยืนยันตัวตน"],
  ["concepts", "แนวคิดสำคัญ"],
  ["endpoints", "Endpoints"],
  ["webhook", "Webhook"],
  ["example", "ตัวอย่างครบวงจร"],
  ["banks", "รหัสธนาคาร"],
  ["errors", "รหัสข้อผิดพลาด"],
  ["checklist", "ก่อนขึ้นใช้งานจริง"],
  ["faq", "คำถามที่พบบ่อย"],
];

export const ENDPOINTS: EndpointDoc[] = [
  {
    id: "create-user",
    method: "POST",
    path: "/api/users",
    title: "สร้างผู้ใช้",
    text: "สร้างบัญชีลูกค้าหนึ่งคนในระบบ ทำครั้งเดียวต่อลูกค้า แล้วเก็บ id ไว้ใช้สร้างรายการฝากครั้งถัดไป ชื่อ ธนาคาร และเลขบัญชีที่ส่งมาต้องเป็นบัญชีที่ลูกค้าจะใช้โอนเงินเข้ามา (ไม่ใช่บัญชีรับเงินของร้าน) เพราะในโหมด matchBy เป็น sender ระบบใช้ข้อมูลนี้ตรวจว่าเงินเข้ามาเป็นของใคร ธนาคารและเลขบัญชีเดียวกันสมัครซ้ำไม่ได้",
    params: [
      { name: "firstName", type: "string", required: true, text: "ชื่อ ไม่เกิน 60 ตัวอักษร" },
      { name: "lastName", type: "string", required: true, text: "นามสกุล ไม่เกิน 60 ตัวอักษร" },
      { name: "bank", type: "string", required: true, text: "รหัสธนาคาร ดูหัวข้อรหัสธนาคาร" },
      { name: "accountNo", type: "string", required: true, text: "เลขบัญชี 10 ถึง 15 หลัก (ขีดและช่องว่างถูกตัดออกให้)" },
    ],
    request: `curl -X POST ${BASE}/api/users \\
  -H "Authorization: Bearer $GATEWAY_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"firstName":"สมชาย","lastName":"ใจดี","bank":"KTB","accountNo":"1112223334"}'`,
    response: `{
  "id": 3,
  "firstName": "สมชาย",
  "lastName": "ใจดี",
  "bank": "KTB",
  "balance": "0.00",
  "accountNo": "1112223334"
}`,
    status: "201 Created",
    errors: [
      ["400", "invalid_first_name / invalid_last_name / invalid_bank / invalid_account_no", "ข้อมูลไม่ถูกต้อง"],
      ["409", "account_already_registered", "ธนาคารและเลขบัญชีนี้ถูกสมัครแล้ว ให้ใช้ id ที่เคยได้รับ"],
    ],
  },
  {
    id: "get-user",
    method: "GET",
    path: "/api/users/:id",
    title: "ดูเครดิตคงเหลือ",
    text: "คืนข้อมูลผู้ใช้และยอดเครดิตคงเหลือ เครดิตเพิ่มขึ้นอัตโนมัติเมื่อรายการฝากชำระสำเร็จ",
    request: `curl ${BASE}/api/users/3 \\
  -H "Authorization: Bearer $GATEWAY_API_KEY"`,
    response: `{
  "id": 3,
  "firstName": "สมชาย",
  "lastName": "ใจดี",
  "bank": "KTB",
  "balance": "100.86"
}`,
    status: "200 OK",
    errors: [["404", "not_found", "ไม่พบผู้ใช้"]],
  },
  {
    id: "create-deposit",
    method: "POST",
    path: "/api/deposits",
    title: "สร้างคำขอฝากเงิน",
    text: "ขอยอดโอนหนึ่งรายการ ระบบคืนยอดที่ลูกค้าต้องโอน (payAmount) กับบัญชีปลายทาง (payTo) แสดงสองค่านี้ให้ลูกค้า ถ้า matchBy เป็น amount ลูกค้าต้องโอนตรงทุกสตางค์ (ระบบบวกเศษสตางค์ให้ไม่ซ้ำ) ถ้าเป็น sender ยอดเท่าที่ขอ แต่ต้องโอนจากบัญชีที่ลงทะเบียนไว้ตอนสร้างผู้ใช้ ดูหัวข้อแนวคิดสำคัญ",
    params: [
      { name: "userId", type: "integer", required: true, text: "id ผู้ใช้จาก POST /api/users" },
      { name: "amountBaht", type: "integer", required: true, text: "ยอดเป็นบาทเต็ม ต่ำสุด 10 สูงสุด 50,000 (ห้ามมีทศนิยม)" },
      {
        name: "externalRef",
        type: "string",
        text: "เลขอ้างอิงของคุณ เช่น เลขออเดอร์ ใช้ได้ a-z A-Z 0-9 _ . : - ยาวไม่เกิน 64 ตัว ไม่ซ้ำกันทั้งระบบ ใช้กันสร้างรายการซ้ำ",
      },
      {
        name: "callbackUrl",
        type: "string",
        text: "URL (http หรือ https) ที่ให้ระบบแจ้งเมื่อชำระสำเร็จ ดูหัวข้อ Webhook ถ้าส่ง externalRef ซ้ำ ระบบคืนรายการเดิมและไม่เปลี่ยน callbackUrl ที่เคยบันทึกไว้",
      },
    ],
    request: `curl -X POST ${BASE}/api/deposits \\
  -H "Authorization: Bearer $GATEWAY_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "userId": 3,
    "amountBaht": 100,
    "externalRef": "ORDER-1001",
    "callbackUrl": "https://shop.example.com/hooks/pay"
  }'`,
    response: `{
  "id": 12,
  "externalRef": "ORDER-1001",
  "status": "pending",
  "matchBy": "amount",
  "payAmount": "100.37",
  "expiresAt": "2026-12-04T16:45:00.000Z",
  "payTo": {
    "bank": "KBANK",
    "accountNo": "1234567890",
    "accountName": "บริษัท ตัวอย่าง จำกัด"
  }
}`,
    status: "201 Created (รายการใหม่) หรือ 200 OK (พบรายการเดิมจาก externalRef เดียวกัน)",
    errors: [
      ["400", "invalid_amount", "amountBaht ไม่ใช่จำนวนเต็ม"],
      ["400", "amount_out_of_range", "ยอดต่ำกว่า 10 หรือเกิน 50,000 (มี min, max ใน response)"],
      ["400", "invalid_external_ref / invalid_callback_url", "รูปแบบไม่ถูกต้อง"],
      ["404", "user_not_found", "ไม่พบ userId"],
      ["409", "external_ref_conflict", "externalRef นี้เคยใช้กับผู้ใช้หรือยอดอื่นแล้ว"],
      ["409", "receiver_not_configured", "ยังไม่ได้ตั้งบัญชีรับเงินที่หน้าตั้งค่า"],
      ["503", "busy_try_again_later", "ยอดว่างหมดชั่วคราว ลองใหม่อีกครั้ง"],
    ],
  },
  {
    id: "get-deposit",
    method: "GET",
    path: "/api/deposits/:id",
    title: "ดูสถานะรายการฝาก",
    text: "ใช้ตรวจสถานะด้วย id ที่ได้ตอนสร้าง รายการที่เลยเวลาจะถูกเปลี่ยนเป็น expired ให้อัตโนมัติเมื่อมีการเรียกดู",
    request: `curl ${BASE}/api/deposits/12 \\
  -H "Authorization: Bearer $GATEWAY_API_KEY"`,
    response: `{
  "id": 12,
  "userId": 3,
  "externalRef": "ORDER-1001",
  "status": "paid",
  "payAmount": "100.37",
  "expiresAt": "2026-12-04T16:45:00.000Z",
  "paidAt": "2026-12-04T16:32:10.000Z"
}`,
    status: "200 OK",
    errors: [["404", "not_found", "ไม่พบรายการ"]],
  },
  {
    id: "find-deposit",
    method: "GET",
    path: "/api/deposits?externalRef=",
    title: "ค้นหารายการจากเลขอ้างอิงของคุณ",
    text: "ใช้เมื่อคุณเก็บแค่เลขออเดอร์ของตัวเอง ไม่ได้เก็บ id ของระบบนี้ ผลลัพธ์รูปแบบเดียวกับดูสถานะรายการฝาก",
    params: [{ name: "externalRef", type: "string", required: true, text: "เลขอ้างอิงที่ส่งตอนสร้างรายการ" }],
    request: `curl "${BASE}/api/deposits?externalRef=ORDER-1001" \\
  -H "Authorization: Bearer $GATEWAY_API_KEY"`,
    response: `{
  "id": 12,
  "userId": 3,
  "externalRef": "ORDER-1001",
  "status": "pending",
  "payAmount": "100.37",
  "expiresAt": "2026-12-04T16:45:00.000Z",
  "paidAt": null
}`,
    status: "200 OK",
    errors: [
      ["400", "external_ref_required", "ไม่ได้ส่ง externalRef"],
      ["404", "not_found", "ไม่พบรายการ"],
    ],
  },
  {
    id: "cancel-deposit",
    method: "POST",
    path: "/api/deposits/:id/cancel",
    title: "ยกเลิกรายการที่ยังรอชำระ",
    text: "ใช้เมื่อลูกค้าไม่จ่ายแล้ว ยอดเศษสตางค์ที่จองไว้จะถูกปล่อยให้รายการอื่นใช้ได้ทันที ยกเลิกได้เฉพาะรายการที่สถานะ pending",
    request: `curl -X POST ${BASE}/api/deposits/12/cancel \\
  -H "Authorization: Bearer $GATEWAY_API_KEY"`,
    response: `{
  "id": 12,
  "userId": 3,
  "externalRef": "ORDER-1001",
  "status": "cancelled",
  "payAmount": "100.37",
  "expiresAt": "2026-12-04T16:45:00.000Z",
  "paidAt": null
}`,
    status: "200 OK",
    errors: [
      ["404", "not_found", "ไม่พบรายการ"],
      ["409", "already_paid", "ชำระแล้ว ยกเลิกไม่ได้"],
      ["409", "not_cancellable", "หมดอายุหรือยกเลิกไปแล้ว"],
    ],
  },
];

export const HOOK_BODY = `{
  "event": "deposit.paid",
  "depositId": 12,
  "userId": 3,
  "externalRef": "ORDER-1001",
  "amount": "100.37",
  "paidAt": "2026-12-04T16:32:10.000Z"
}`;

export const HOOK_FIELDS: Field[] = [
  { name: "event", type: "string", text: "ตอนนี้มีค่าเดียวคือ deposit.paid" },
  { name: "depositId", type: "integer", text: "id รายการฝากในระบบนี้" },
  { name: "userId", type: "integer", text: "id ผู้ใช้ที่ได้รับเครดิต" },
  { name: "externalRef", type: "string | null", text: "เลขอ้างอิงที่คุณส่งตอนสร้าง (ถ้าไม่ได้ส่งจะเป็น null)" },
  { name: "amount", type: "string", text: "ยอดที่ได้รับจริง เป็นบาท ทศนิยม 2 ตำแหน่ง" },
  { name: "paidAt", type: "string", text: "เวลาที่จับคู่เงินเข้า รูปแบบ ISO 8601 (UTC)" },
];

export const VERIFY_NODE = `import { createHmac, timingSafeEqual } from "node:crypto";

export async function POST(request: Request) {
  const raw = await request.text();
  const expected = createHmac("sha256", process.env.GATEWAY_WEBHOOK_SECRET!).update(raw).digest("hex");
  const given = request.headers.get("x-signature") ?? "";
  const valid = given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
  if (!valid) return new Response("bad signature", { status: 401 });

  const event = JSON.parse(raw);
  await markOrderPaid(event.externalRef, event.depositId);
  return new Response("ok");
}`;

export const VERIFY_PHP = `<?php
$raw = file_get_contents('php://input');
$expected = hash_hmac('sha256', $raw, getenv('GATEWAY_WEBHOOK_SECRET'));
$given = $_SERVER['HTTP_X_SIGNATURE'] ?? '';

if (!hash_equals($expected, $given)) {
    http_response_code(401);
    exit('bad signature');
}

$event = json_decode($raw, true);
mark_order_paid($event['externalRef'], $event['depositId']);
echo 'ok';`;

export const VERIFY_PY = `import hmac, hashlib, os
from flask import Flask, request, abort

app = Flask(__name__)

@app.post("/hooks/pay")
def pay_hook():
    raw = request.get_data()
    expected = hmac.new(os.environ["GATEWAY_WEBHOOK_SECRET"].encode(), raw, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, request.headers.get("x-signature", "")):
        abort(401)
    event = request.get_json()
    mark_order_paid(event["externalRef"], event["depositId"])
    return "ok"`;

export const EXAMPLE_CHECKOUT = `// 1) ลูกค้ากดจ่ายที่เว็บคุณ (ฝั่งเซิร์ฟเวอร์)
export async function createPayment(order: { id: string; userId: number; baht: number }) {
  const res = await fetch("${BASE}/api/deposits", {
    method: "POST",
    headers: {
      Authorization: \`Bearer \${process.env.GATEWAY_API_KEY}\`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      userId: order.userId,
      amountBaht: order.baht,
      externalRef: order.id,
      callbackUrl: "https://shop.example.com/hooks/pay",
    }),
  });
  if (!res.ok) throw new Error((await res.json()).error);
  return res.json();
}

// 2) แสดงให้ลูกค้า: payAmount, payTo.bank, payTo.accountNo, payTo.accountName, expiresAt
// 3) ลูกค้าโอน ระบบจับคู่เอง แล้วเรียก webhook ของคุณ (ดูหัวข้อ Webhook)`;

export const EXAMPLE_POLL = `// เสริม: หน้าชำระเงินของคุณถามสถานะทุก 3 วินาทีผ่านเซิร์ฟเวอร์ของคุณ
async function waitForPayment(depositId: number) {
  for (;;) {
    const res = await fetch(\`${BASE}/api/deposits/\${depositId}\`, {
      headers: { Authorization: \`Bearer \${process.env.GATEWAY_API_KEY}\` },
    });
    const { status } = await res.json();
    if (status !== "pending") return status;
    await new Promise((r) => setTimeout(r, 3000));
  }
}`;

export const ERRORS: [string, string, string][] = [
  ["401", "unauthorized", "ไม่ได้แนบ API key หรือ key ไม่ถูกต้อง"],
  ["400", "invalid_amount / amount_out_of_range", "ยอดไม่ใช่จำนวนเต็มบาท หรืออยู่นอกช่วง 10 ถึง 50,000"],
  ["400", "invalid_external_ref / invalid_callback_url", "รูปแบบ externalRef หรือ callbackUrl ไม่ถูกต้อง"],
  ["404", "user_not_found / not_found", "ไม่พบผู้ใช้หรือรายการ"],
  ["409", "external_ref_conflict", "externalRef ซ้ำกับรายการที่ข้อมูลต่างกัน"],
  ["409", "receiver_not_configured", "ยังไม่ได้ตั้งบัญชีรับเงินในหลังบ้าน"],
  ["409", "already_paid / not_cancellable", "ยกเลิกไม่ได้เพราะชำระแล้วหรือสิ้นสุดแล้ว"],
  ["403", "merchant_suspended", "ร้านถูกระงับการใช้งาน ติดต่อผู้ดูแลระบบ"],
  ["503", "busy_try_again_later", "ยอดว่างหมดชั่วคราว ลองใหม่อีกครั้ง"],
];

export const CHECKLIST: string[] = [
  "เก็บ API key ไว้ใน environment ของเซิร์ฟเวอร์เท่านั้น ห้ามอยู่ในโค้ดหน้าเว็บ แอปมือถือ หรือ git",
  "เรียก API ผ่าน HTTPS เสมอ และให้ callbackUrl เป็น https",
  "ตรวจ x-signature ของทุก webhook ก่อนทำอะไรกับออเดอร์ (ใช้การเทียบแบบ constant-time)",
  "ทำให้ฝั่งรับ webhook ปลอดภัยเมื่อได้รับซ้ำ (idempotent) โดยเช็คว่าออเดอร์นั้นจ่ายไปแล้วหรือยัง",
  "ตอบ 2xx ทันทีหลังบันทึกผลสำเร็จ งานหนักให้ทำทีหลัง ระบบรอคำตอบสูงสุด 10 วินาที",
  "ส่ง externalRef เป็นเลขออเดอร์ทุกครั้ง จะได้ไม่เกิดรายการซ้ำเมื่อลูกค้ากดจ่ายสองครั้งหรือเน็ตสะดุด",
  "เก็บ userId ของลูกค้าแต่ละคนไว้ฝั่งคุณ ไม่ต้องสร้างผู้ใช้ซ้ำ",
  "หมั่นตรวจหน้าตั้งค่าของหลังบ้านว่าการเชื่อมต่อ LINE ยังทำงานปกติ ถ้า token หมดอายุ ระบบจะไม่เห็นเงินเข้า",
];

export const FAQ: [string, string][] = [
  [
    "ลูกค้าโอนยอดไม่ตรง หรือ (แบบ sender) โอนจากบัญชีอื่น จะเป็นอย่างไร",
    "ระบบจับคู่ไม่ได้ รายการจะค้างเป็น pending จนหมดอายุ ต้องให้แอดมินตรวจสอบเงินเข้าเอง และไม่มี webhook",
  ],
  [
    "รายการฝากมีอายุเท่าไร",
    "15 นาทีนับจากสร้าง หลังจากนั้นสถานะเป็น expired และยอดที่จองไว้จะถูกปล่อยให้คนอื่นใช้ ถ้าลูกค้าโอนหลังหมดอายุ ระบบจะไม่จับคู่",
  ],
  [
    "ถ้าเว็บผมล่มตอนระบบส่ง webhook",
    "ระบบลองใหม่สูงสุด 8 ครั้ง ห่างกัน 30 วินาที, 1, 2, 4, 8, 16, 32 นาที ระหว่างนั้นคุณเรียก GET /api/deposits/:id เพื่อดูสถานะได้เสมอ",
  ],
  ["ได้รับ webhook ซ้ำได้ไหม", "ได้ เช่นเมื่อคุณตอบช้าจนระบบลองใหม่ ให้ใช้ depositId หรือ externalRef เช็คว่าประมวลผลแล้วหรือยัง"],
  [
    "ลูกค้าโอนเข้าบัญชีโดยไม่สร้างรายการก่อนได้ไหม",
    "ในโหมด sender หน้ากระเป๋าเงินของระบบนี้ให้ลูกค้าโอนจำนวนเท่าไรก็ได้โดยไม่ต้องสร้างรายการ ระบบเติมเครดิตให้ผู้ใช้อัตโนมัติจากข้อมูลผู้โอน (ไม่มี webhook และไม่มี externalRef) ส่วนการเรียกผ่าน API ยังต้องสร้างรายการและโอนตามยอดที่ขอเสมอ เพื่อให้ผูกกับออเดอร์ได้",
  ],
  [
    "หลายร้านใช้ระบบเดียวกันได้ไหม",
    "ได้ ทุกร้านมีบัญชีผู้ใช้ API key บัญชีรับเงิน และการเชื่อมต่อ LINE ของตัวเอง ข้อมูลแยกจากกันทั้งหมด ร้านหนึ่งมองไม่เห็นข้อมูลของร้านอื่น และบัญชีธนาคารรับเงินหนึ่งบัญชีใช้ได้ร้านเดียว",
  ],
  [
    "ทดสอบโดยไม่โอนเงินจริงได้ไหม",
    'ได้ ส่งข้อความธนาคารจำลองเข้า POST /api/webhooks/bank ด้วยสคริปต์ scripts/send-bank-message.mjs ของ project นี้ (ตั้งตัวแปร GATEWAY_API_KEY และ GATEWAY_WEBHOOK_SECRET ของร้านคุณก่อน) ระบบจะจับคู่เหมือนเงินเข้าจริง ตัวอย่างโหมด amount: node scripts/send-bank-message.mjs 100.37 ตัวอย่างโหมด sender: node scripts/send-bank-message.mjs 100 --name "นาย สมชาย ใจดี" --bank KTB --tail 1234',
  ],
];
