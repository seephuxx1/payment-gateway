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
  ["sandbox", "โหมดทดสอบ (Sandbox)"],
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
      ["400", "invalid_json", "body ไม่ใช่ JSON object"],
      [
        "409",
        "account_already_registered",
        'ธนาคารและเลขบัญชีนี้ถูกสมัครแล้ว ใน body จะมี id ของผู้ใช้เดิมให้ ({"error":"account_already_registered","id":3})',
      ],
      ["413", "payload_too_large", "body เกิน 16 KB"],
    ],
  },
  {
    id: "find-user",
    method: "GET",
    path: "/api/users?bank=&accountNo=",
    title: "ค้นหาผู้ใช้จากบัญชีธนาคาร (scope users:read)",
    text: "ใช้เมื่อคุณทำ id หายหรือยังไม่เคยเก็บ id ค้นจากธนาคารและเลขบัญชีที่ลูกค้าลงทะเบียนไว้ ผลลัพธ์รูปแบบเดียวกับดูเครดิตคงเหลือ",
    params: [
      { name: "bank", type: "string", required: true, text: "รหัสธนาคาร" },
      { name: "accountNo", type: "string", required: true, text: "เลขบัญชี 10 ถึง 15 หลัก" },
    ],
    request: `curl "${BASE}/api/users?bank=KTB&accountNo=1112223334" \\
  -H "Authorization: Bearer $GATEWAY_API_KEY"`,
    response: `{
  "id": 3,
  "firstName": "สมชาย",
  "lastName": "ใจดี",
  "bank": "KTB",
  "balance": "100.86"
}`,
    status: "200 OK",
    errors: [
      ["400", "invalid_query", "bank หรือ accountNo ไม่ถูกต้อง"],
      ["404", "not_found", "ไม่พบผู้ใช้ที่ใช้บัญชีนี้"],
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
    title: "สร้างคำขอฝากเงิน (scope deposits:write)",
    text: "ขอยอดโอนหนึ่งรายการ ระบบคืนยอดที่ลูกค้าต้องโอน (payAmount) กับบัญชีปลายทาง (payTo) แสดงสองค่านี้ให้ลูกค้า หรือส่งลูกค้าไปที่ payUrl ซึ่งเป็นหน้าชำระเงินสำเร็จรูปของระบบ (มีนับเวลา เลขบัญชี และเปลี่ยนเป็น “ชำระสำเร็จ” เองเมื่อเงินเข้า) ถ้า matchBy เป็น amount ลูกค้าต้องโอนตรงทุกสตางค์ (ระบบบวกเศษสตางค์ให้ไม่ซ้ำ) ถ้าเป็น sender ยอดเท่าที่ขอ แต่ต้องโอนจากบัญชีที่ลงทะเบียนไว้ตอนสร้างผู้ใช้ ดูหัวข้อแนวคิดสำคัญ",
    params: [
      { name: "userId", type: "integer", required: true, text: "id ผู้ใช้จาก POST /api/users" },
      {
        name: "amountBaht",
        type: "integer",
        required: true,
        text: "ยอดเป็นบาทเต็ม ส่งเป็นตัวเลข (ไม่ใช่ string) ห้ามมีทศนิยม ช่วงตามที่ร้านตั้ง ค่าเริ่มต้น 10 ถึง 50,000 ดู min/max ใน error amount_out_of_range",
      },
      {
        name: "externalRef",
        type: "string",
        text: "เลขอ้างอิงของคุณ เช่น เลขออเดอร์ ใช้ได้ a-z A-Z 0-9 _ . : - ยาวไม่เกิน 64 ตัว ไม่ซ้ำกันทั้งระบบ ใช้กันสร้างรายการซ้ำ",
      },
      {
        name: "callbackUrl",
        type: "string",
        text: "URL (http หรือ https) ที่ให้ระบบแจ้งเมื่อชำระสำเร็จ ต้องเป็นที่อยู่สาธารณะ ระบบไม่เรียก localhost หรือเครือข่ายภายใน และไม่รับ URL ที่ฝัง user:password ดูหัวข้อ Webhook ถ้าส่ง externalRef ซ้ำ ระบบคืนรายการเดิมและไม่เปลี่ยน callbackUrl ที่เคยบันทึกไว้ (นอกจากนี้ endpoint ที่ตั้งในหน้า Webhook ของหลังบ้านก็ได้รับ event เดียวกัน)",
      },
      {
        name: "returnUrl",
        type: "string",
        text: "URL ที่ให้ปุ่ม “กลับไปยังร้านค้า” ในหน้าชำระเงินสำเร็จพาลูกค้ากลับ (http หรือ https)",
      },
      {
        name: "receiverId",
        type: "integer",
        text: "เลือกบัญชีรับเงินของร้านที่ต้องการ (ถ้าร้านมีหลายบัญชี) ไม่ส่งจะใช้บัญชีหลัก",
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
  "receiverId": 1,
  "payUrl": "https://YOUR_GATEWAY_DOMAIN/pay/Xk3...",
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
      ["409", "receiver_not_configured", "ยังไม่ได้ตั้งบัญชีรับเงินที่หน้าบัญชีรับเงิน"],
      ["403", "customer_blocked", "ลูกค้าคนนี้ถูกระงับโดยร้าน"],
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
  {
    id: "create-withdrawal",
    method: "POST",
    path: "/api/withdrawals",
    title: "สร้างคำขอถอนเครดิต (scope withdrawals:write)",
    text: "ตัดเครดิตของลูกค้าทันทีและสร้างคำขอถอนเป็น pending ร้านตรวจสอบแล้วโอนเงินเข้าบัญชีที่ลูกค้าลงทะเบียนไว้ ถ้าโอนจากบัญชีที่เชื่อมต่อ Payment ระบบยืนยัน paid ให้เองจากข้อความเงินออก ถ้าถูกปฏิเสธหรือยกเลิกเครดิตจะถูกคืน ต้องเปิดการถอนที่หน้าตั้งค่าก่อน",
    params: [
      { name: "userId", type: "integer", required: true, text: "id ผู้ใช้" },
      {
        name: "amountBaht",
        type: "number",
        required: true,
        text: "ยอดที่ต้องการถอน (ขั้นต่ำและสูงสุดตามที่ร้านตั้ง) หักค่าธรรมเนียมจากยอดนี้",
      },
      { name: "externalRef", type: "string", text: "เลขอ้างอิงของคุณ ส่งซ้ำจะได้คำขอเดิม ไม่ตัดเครดิตซ้ำ" },
    ],
    request: `curl -X POST ${BASE}/api/withdrawals \\
  -H "Authorization: Bearer $GATEWAY_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"userId":3,"amountBaht":500,"externalRef":"WD-77"}'`,
    response: `{
  "id": 5,
  "userId": 3,
  "externalRef": "WD-77",
  "status": "pending",
  "amount": "500.00",
  "fee": "5.00",
  "net": "495.00",
  "destination": { "bank": "KTB", "accountNo": "1112223334", "accountName": "สมชาย ใจดี" },
  "rejectReason": null,
  "requestedAt": "2026-12-04T16:32:10.000Z",
  "paidAt": null
}`,
    status: "201 Created (หรือ 200 OK ถ้าเป็น externalRef เดิม)",
    errors: [
      ["400", "invalid_amount / amount_out_of_range", "ยอดไม่ถูกต้องหรืออยู่นอกช่วงที่ร้านกำหนด"],
      ["404", "user_not_found", "ไม่พบผู้ใช้"],
      ["409", "disabled", "ร้านยังไม่เปิดให้ถอน"],
      ["409", "insufficient_balance", "เครดิตไม่พอ"],
      ["403", "customer_blocked", "ลูกค้าถูกระงับ"],
    ],
  },
  {
    id: "get-withdrawal",
    method: "GET",
    path: "/api/withdrawals/:id",
    title: "ดูสถานะคำขอถอน (scope withdrawals:read)",
    text: "สถานะ: pending (รอตรวจสอบ) → approved (อนุมัติรอโอน) → paid (โอนแล้ว) หรือ rejected / cancelled (คืนเครดิตแล้ว) ดูรายการทั้งหมดได้ที่ GET /api/withdrawals?status=pending",
    request: `curl ${BASE}/api/withdrawals/5 \\
  -H "Authorization: Bearer $GATEWAY_API_KEY"`,
    response: `{ "id": 5, "status": "paid", "amount": "500.00", "net": "495.00", "paidAt": "2026-12-04T17:02:44.000Z" }`,
    status: "200 OK",
    errors: [["404", "not_found", "ไม่พบคำขอ"]],
  },
  {
    id: "cancel-withdrawal",
    method: "POST",
    path: "/api/withdrawals/:id/cancel",
    title: "ยกเลิกคำขอถอน (scope withdrawals:write)",
    text: "ยกเลิกได้เฉพาะสถานะ pending เครดิตจะถูกคืนให้ลูกค้าทันที",
    request: `curl -X POST ${BASE}/api/withdrawals/5/cancel \\
  -H "Authorization: Bearer $GATEWAY_API_KEY"`,
    response: `{ "id": 5, "status": "cancelled", "amount": "500.00" }`,
    status: "200 OK",
    errors: [
      ["404", "not_found", "ไม่พบคำขอ"],
      ["409", "invalid_state", "คำขอถูกอนุมัติหรือจบไปแล้ว"],
    ],
  },
];

export const SANDBOX_ENDPOINTS: EndpointDoc[] = [
  {
    id: "sandbox-pay-deposit",
    method: "POST",
    path: "/api/sandbox/deposits/{id}/pay",
    title: "จำลองว่าลูกค้าโอนเงินแล้ว (test key เท่านั้น)",
    text: "ทำเหมือนเงินเข้าจริงตามยอดของรายการฝากทดสอบที่ยังรอชำระ: รายการเป็น paid เติมเครดิตให้ผู้ใช้ทดสอบ และส่ง webhook deposit.paid (livemode เป็น false) ไปยัง callbackUrl และ endpoint ทดสอบ ต้องใช้ scope deposits:write",
    request: `curl -X POST ${BASE}/api/sandbox/deposits/12/pay \\
  -H "Authorization: Bearer $GATEWAY_TEST_KEY"`,
    response: `{
  "id": 12,
  "userId": 3,
  "externalRef": "ORDER-1001",
  "status": "paid",
  "payAmount": "100.37",
  "paidAt": "2026-12-04T16:32:10.000Z"
}`,
    status: "200 OK",
    errors: [
      ["403", "sandbox_only", "เรียกด้วย key จริง ใช้ได้เฉพาะ test key"],
      ["404", "not_found", "ไม่พบรายการฝากในโหมดทดสอบ"],
      ["409", "not_pending", "รายการนี้ชำระแล้ว หมดอายุ หรือถูกยกเลิก"],
    ],
  },
  {
    id: "sandbox-credit-user",
    method: "POST",
    path: "/api/sandbox/users/{id}/credit",
    title: "เติมเครดิตทดสอบให้ผู้ใช้ (test key เท่านั้น)",
    text: "เพิ่มเครดิตให้ผู้ใช้ทดสอบโดยไม่ต้องสร้างรายการฝาก ใช้ก่อนลองสร้างคำขอถอน ต้องใช้ scope users:write",
    params: [{ name: "amountBaht", type: "number", required: true, text: "จำนวนบาทที่เติม (มากกว่า 0)" }],
    request: `curl -X POST ${BASE}/api/sandbox/users/3/credit \\
  -H "Authorization: Bearer $GATEWAY_TEST_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"amountBaht":1000}'`,
    response: `{ "userId": 3, "balance": "1000.00" }`,
    status: "200 OK",
    errors: [
      ["400", "invalid_amount", "จำนวนเงินไม่ถูกต้อง"],
      ["403", "sandbox_only", "เรียกด้วย key จริง"],
      ["404", "not_found", "ไม่พบผู้ใช้ทดสอบ"],
    ],
  },
  {
    id: "sandbox-withdrawal-action",
    method: "POST",
    path: "/api/sandbox/withdrawals/{id}/{action}",
    title: "จำลองทีมงานจัดการคำขอถอน (test key เท่านั้น)",
    text: "action เป็น approve (อนุมัติ) pay (โอนแล้ว) หรือ reject (ปฏิเสธ คืนเครดิต ส่ง reason ใน body ได้) ทำให้ลองครบวงจรการถอนและรับ webhook withdrawal.paid / withdrawal.rejected ได้โดยไม่มีคนกดในหลังบ้าน ต้องใช้ scope withdrawals:write",
    request: `curl -X POST ${BASE}/api/sandbox/withdrawals/5/pay \\
  -H "Authorization: Bearer $GATEWAY_TEST_KEY"`,
    response: `{
  "id": 5,
  "userId": 3,
  "status": "paid",
  "amount": "500.00",
  "fee": "0.00",
  "net": "500.00",
  "paidAt": "2026-12-04T16:40:00.000Z"
}`,
    status: "200 OK",
    errors: [
      ["403", "sandbox_only", "เรียกด้วย key จริง"],
      ["404", "not_found", "ไม่พบคำขอถอน หรือ action ไม่ถูกต้อง"],
      ["409", "invalid_state", "สถานะปัจจุบันทำรายการนี้ไม่ได้ เช่น จ่ายไปแล้ว"],
    ],
  },
];

export const HOOK_BODY = `{
  "id": "evt_8f3a…",
  "event": "deposit.paid",
  "livemode": true,
  "createdAt": "2026-12-04T16:32:11.000Z",
  "depositId": 12,
  "userId": 3,
  "externalRef": "ORDER-1001",
  "amount": "100.37",
  "paidAt": "2026-12-04T16:32:10.000Z",
  "data": { "depositId": 12, "userId": 3, "externalRef": "ORDER-1001", "amount": "100.37", "paidAt": "2026-12-04T16:32:10.000Z" }
}`;

export const HOOK_FIELDS: Field[] = [
  { name: "id", type: "string", text: "รหัสเหตุการณ์ ใช้กันประมวลผลซ้ำ" },
  {
    name: "event",
    type: "string",
    text: "deposit.paid, deposit.cancelled, withdrawal.requested, withdrawal.paid, withdrawal.rejected, customer.created, balance.adjusted (ส่งเฉพาะ event ที่เลือกไว้ในหน้า Webhook) และ webhook.test เมื่อกดทดสอบ",
  },
  {
    name: "livemode",
    type: "boolean",
    text: "true = เหตุการณ์จริง, false = มาจากโหมดทดสอบ (Sandbox) ควรไม่ทำอะไรกับออเดอร์จริงเมื่อเป็น false",
  },
  { name: "createdAt", type: "string", text: "เวลาสร้างเหตุการณ์ ISO 8601" },
  { name: "data", type: "object", text: "ข้อมูลของเหตุการณ์ (ฟิลด์ระดับบนเดิมของ deposit.paid ยังส่งซ้ำไว้ให้ระบบเก่า)" },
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
  ["401", "unauthorized", "ไม่ได้แนบ API key หรือ key ไม่ถูกต้อง (ใช้ header Authorization: Bearer <key>)"],
  ["400", "invalid_json", "body ไม่ใช่ JSON object"],
  ["400", "invalid_query", "พารามิเตอร์ค้นหาไม่ถูกต้อง"],
  ["413", "payload_too_large", "body ใหญ่เกินกำหนด (16 KB, ส่งข้อความธนาคาร 64 KB)"],
  ["403", "insufficient_scope", "key นี้ไม่มีสิทธิ์ที่ endpoint ต้องการ (มี scope ใน response) สร้าง key ใหม่ที่หน้า API Key"],
  [
    "403",
    "ip_not_allowed",
    "key นี้ถูกจำกัดไอพี และคำขอมาจากไอพีที่ไม่อยู่ในรายการ (ไอพีที่ระบบเห็นอยู่ใน response ฟิลด์ ip) เพิ่มไอพีเซิร์ฟเวอร์ที่หน้า API Key",
  ],
  ["403", "merchant_pending", "ร้านยังรอแอดมินอนุมัติ"],
  ["429", "rate_limited", "เรียกเกิน 240 ครั้งต่อนาทีต่อ key ดู header retry-after"],
  ["400", "invalid_amount / amount_out_of_range", "ยอดไม่ใช่จำนวนเต็มบาท หรืออยู่นอกช่วง 10 ถึง 50,000"],
  [
    "400",
    "invalid_external_ref / invalid_callback_url / invalid_return_url / invalid_receiver_id",
    "รูปแบบ externalRef, callbackUrl (ต้องเป็นที่อยู่สาธารณะ), returnUrl หรือ receiverId ไม่ถูกต้อง",
  ],
  ["404", "user_not_found / not_found", "ไม่พบผู้ใช้ รายการฝาก หรือคำขอถอน"],
  ["409", "disabled / insufficient_balance / invalid_state", "ร้านปิดการถอน เครดิตไม่พอ หรือสถานะไม่อนุญาต"],
  ["409", "external_ref_conflict", "externalRef ซ้ำกับรายการที่ข้อมูลต่างกัน"],
  ["409", "receiver_not_configured", "ยังไม่ได้ตั้งบัญชีรับเงินในหลังบ้าน"],
  ["409", "already_paid / not_cancellable", "ยกเลิกไม่ได้เพราะชำระแล้วหรือสิ้นสุดแล้ว"],
  ["403", "merchant_suspended", "ร้านถูกระงับการใช้งาน ติดต่อผู้ดูแลระบบ"],
  ["503", "busy_try_again_later", "ยอดว่างหมดชั่วคราว ลองใหม่อีกครั้ง"],
];

export const CHECKLIST: string[] = [
  "สร้าง API key แยกตามงาน และให้เฉพาะสิทธิ์ที่จำเป็น (เช่น เว็บฝั่งหน้าบ้านไม่ต้องมี withdrawals:write)",
  "เก็บ API key ไว้ใน environment ของเซิร์ฟเวอร์เท่านั้น ห้ามอยู่ในโค้ดหน้าเว็บ แอปมือถือ หรือ git",
  "เรียก API ผ่าน HTTPS เสมอ และให้ callbackUrl เป็น https",
  "ตรวจ x-signature ของทุก webhook ก่อนทำอะไรกับออเดอร์ (ใช้การเทียบแบบ constant-time)",
  "ทำให้ฝั่งรับ webhook ปลอดภัยเมื่อได้รับซ้ำ (idempotent) โดยเช็คว่าออเดอร์นั้นจ่ายไปแล้วหรือยัง",
  "ตอบ 2xx ทันทีหลังบันทึกผลสำเร็จ งานหนักให้ทำทีหลัง ระบบรอคำตอบสูงสุด 10 วินาที",
  "ส่ง externalRef เป็นเลขออเดอร์ทุกครั้ง จะได้ไม่เกิดรายการซ้ำเมื่อลูกค้ากดจ่ายสองครั้งหรือเน็ตสะดุด",
  "เก็บ userId ของลูกค้าแต่ละคนไว้ฝั่งคุณ ไม่ต้องสร้างผู้ใช้ซ้ำ",
  "หมั่นตรวจหน้าตั้งค่าของหลังบ้านว่าการเชื่อมต่อ Payment ยังทำงานปกติ ถ้า token หมดอายุ ระบบจะไม่เห็นเงินเข้า",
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
    "ได้ ทุกร้านมีบัญชีผู้ใช้ API key บัญชีรับเงิน และการเชื่อมต่อ Payment ของตัวเอง ข้อมูลแยกจากกันทั้งหมด ร้านหนึ่งมองไม่เห็นข้อมูลของร้านอื่น และบัญชีธนาคารรับเงินหนึ่งบัญชีใช้ได้ร้านเดียว",
  ],
  [
    "ทดสอบโดยไม่โอนเงินจริงได้ไหม",
    'ได้ วิธีที่ง่ายที่สุดคือโหมดทดสอบ (Sandbox) ดูหัวข้อ "โหมดทดสอบ" ด้านบน ได้ test key แยกจากของจริง จำลองเงินเข้าได้ในคำสั่งเดียว ส่วนวิธีเดิมคือส่งข้อความธนาคารจำลองเข้า POST /api/webhooks/bank ด้วยสคริปต์ scripts/send-bank-message.mjs ของ project นี้ (ตั้งตัวแปร GATEWAY_API_KEY และ GATEWAY_WEBHOOK_SECRET ของร้านคุณก่อน) ระบบจะจับคู่เหมือนเงินเข้าจริง ตัวอย่างโหมด amount: node scripts/send-bank-message.mjs 100.37 ตัวอย่างโหมด sender: node scripts/send-bank-message.mjs 100 --name "นาย สมชาย ใจดี" --bank KTB --tail 1234',
  ],
];
