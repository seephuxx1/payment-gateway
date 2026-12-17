const errorSchema = { type: "object", properties: { error: { type: "string" } }, required: ["error"] };

const depositStatus = {
  type: "object",
  properties: {
    id: { type: "integer", example: 12 },
    userId: { type: "integer", example: 3 },
    externalRef: { type: ["string", "null"], example: "ORDER-1001" },
    status: { type: "string", enum: ["pending", "paid", "expired", "cancelled"] },
    payAmount: { type: "string", example: "100.37" },
    expiresAt: { type: "string", format: "date-time" },
    paidAt: { type: ["string", "null"], format: "date-time" },
  },
};

const withdrawal = {
  type: "object",
  properties: {
    id: { type: "integer", example: 5 },
    userId: { type: "integer", example: 3 },
    externalRef: { type: ["string", "null"] },
    status: { type: "string", enum: ["pending", "approved", "paid", "rejected", "cancelled"] },
    amount: { type: "string", example: "500.00" },
    fee: { type: "string", example: "5.00" },
    net: { type: "string", example: "495.00" },
    destination: {
      type: "object",
      properties: { bank: { type: "string" }, accountNo: { type: "string" }, accountName: { type: "string" } },
    },
    rejectReason: { type: ["string", "null"] },
    requestedAt: { type: "string", format: "date-time" },
    paidAt: { type: ["string", "null"], format: "date-time" },
  },
};

const depositCreated = {
  type: "object",
  properties: {
    id: { type: "integer", example: 12 },
    externalRef: { type: ["string", "null"], example: "ORDER-1001" },
    matchBy: { type: "string", enum: ["amount", "sender"] },
    receiverId: { type: "integer", example: 1 },
    payUrl: { type: "string", format: "uri", description: "หน้าชำระเงินสำเร็จรูปของระบบ" },
    status: { type: "string", enum: ["pending", "paid", "expired", "cancelled"] },
    payAmount: { type: "string", example: "100.37" },
    expiresAt: { type: "string", format: "date-time" },
    payTo: {
      type: "object",
      properties: {
        bank: { type: "string", example: "KBANK" },
        accountNo: { type: "string", example: "1234567890" },
        accountName: { type: "string", example: "บริษัท ตัวอย่าง จำกัด" },
      },
    },
  },
};

const user = {
  type: "object",
  properties: {
    id: { type: "integer", example: 3 },
    firstName: { type: "string" },
    lastName: { type: "string" },
    bank: { type: "string", example: "KTB" },
    balance: { type: "string", example: "88.43" },
  },
};

const errorResponse = (description: string) => ({
  description,
  content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
});

const ok = (description: string, schema: string) => ({
  description,
  content: { "application/json": { schema: { $ref: `#/components/schemas/${schema}` } } },
});

const userCreated = {
  type: "object",
  properties: { ...user.properties, accountNo: { type: "string", example: "1112223334" } },
};

const depositPaidEvent = {
  type: "object",
  properties: {
    id: { type: "string", example: "evt_8f3a" },
    event: {
      type: "string",
      enum: [
        "deposit.paid",
        "deposit.cancelled",
        "withdrawal.requested",
        "withdrawal.paid",
        "withdrawal.rejected",
        "customer.created",
        "balance.adjusted",
        "webhook.test",
      ],
    },
    livemode: { type: "boolean", description: "false = เหตุการณ์จากโหมดทดสอบ (Sandbox)" },
    createdAt: { type: "string", format: "date-time" },
    data: { type: "object" },
    depositId: { type: "integer", example: 12 },
    userId: { type: "integer", example: 3 },
    externalRef: { type: ["string", "null"], example: "ORDER-1001" },
    amount: { type: "string", example: "100.37" },
    paidAt: { type: "string", format: "date-time" },
  },
};

const unauthorized = errorResponse("unauthorized: ไม่ได้แนบหรือ API key ไม่ถูกต้อง");

const idParam = { name: "id", in: "path", required: true, schema: { type: "integer" } };

export function buildOpenApi(serverUrl: string) {
  return {
    openapi: "3.1.0",
    info: {
      title: "Payment Gateway API",
      version: "1.0.0",
      description: "รับเงินโอนอัตโนมัติด้วยยอดที่ไม่ซ้ำ (เศษสตางค์) เรียกจากเซิร์ฟเวอร์ของคุณเท่านั้น",
    },
    servers: [{ url: serverUrl }],
    security: [{ bearerAuth: [] }],
    paths: {
      "/api/users": {
        post: {
          summary: "สร้างผู้ใช้",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["firstName", "lastName", "bank", "accountNo"],
                  properties: {
                    firstName: { type: "string" },
                    lastName: { type: "string" },
                    bank: { type: "string", example: "KTB" },
                    accountNo: { type: "string", example: "1234567890" },
                  },
                },
              },
            },
          },
          responses: {
            "201": ok("สร้างสำเร็จ", "UserCreated"),
            "401": unauthorized,
            "400": errorResponse(
              "invalid_first_name, invalid_last_name, invalid_bank, invalid_account_no, invalid_json",
            ),
            "403": errorResponse(
              "insufficient_scope (ต้องมี users:write), ip_not_allowed, merchant_pending, merchant_suspended",
            ),
            "409": {
              description: "account_already_registered: บัญชีนี้ถูกสมัครแล้ว คืน id ของผู้ใช้เดิมใน body",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: { error: { type: "string" }, id: { type: ["integer", "null"], example: 3 } },
                  },
                },
              },
            },
            "413": errorResponse("payload_too_large (เกิน 16 KB)"),
            "429": errorResponse("rate_limited"),
          },
        },
        get: {
          summary: "ค้นหาผู้ใช้จากบัญชีธนาคารที่ลงทะเบียน (scope users:read)",
          parameters: [
            { name: "bank", in: "query", required: true, schema: { type: "string", example: "KTB" } },
            { name: "accountNo", in: "query", required: true, schema: { type: "string", example: "1234567890" } },
          ],
          responses: {
            "200": ok("สำเร็จ", "User"),
            "400": errorResponse("invalid_query"),
            "401": unauthorized,
            "404": errorResponse("not_found"),
          },
        },
      },
      "/api/users/{id}": {
        get: {
          summary: "ดูเครดิตคงเหลือ",
          parameters: [idParam],
          responses: { "200": ok("สำเร็จ", "User"), "401": unauthorized, "404": errorResponse("ไม่พบผู้ใช้") },
        },
      },
      "/api/deposits": {
        post: {
          summary: "สร้างคำขอฝากเงิน",
          description:
            "ส่ง externalRef ซ้ำด้วยข้อมูลเดิมจะได้รายการเดิมกลับมา (200) ไม่สร้างซ้ำ ส่งต่างจากเดิมจะได้ 409 external_ref_conflict",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["userId", "amountBaht"],
                  properties: {
                    userId: { type: "integer" },
                    amountBaht: {
                      type: "integer",
                      minimum: 10,
                      maximum: 50000,
                      description: "ต้องเป็นตัวเลข (ไม่ใช่ string) ช่วงจริงตามที่ร้านตั้ง ดู min/max ใน error amount_out_of_range",
                    },
                    externalRef: { type: "string", pattern: "^[\\w.:-]{1,64}$", example: "ORDER-1001" },
                    callbackUrl: { type: "string", format: "uri", example: "https://shop.example.com/hooks/pay" },
                    returnUrl: { type: "string", format: "uri", description: "ปุ่มกลับร้านในหน้าชำระเงิน" },
                    receiverId: { type: "integer", description: "เลือกบัญชีรับเงิน (ไม่ส่ง = บัญชีหลัก)" },
                  },
                },
              },
            },
          },
          responses: {
            "201": ok("สร้างรายการใหม่", "DepositCreated"),
            "401": unauthorized,
            "200": ok("พบรายการเดิมจาก externalRef", "DepositCreated"),
            "400": errorResponse("invalid_amount, amount_out_of_range, invalid_external_ref, invalid_callback_url"),
            "404": errorResponse("user_not_found"),
            "403": errorResponse("customer_blocked, insufficient_scope, ip_not_allowed, merchant_pending"),
            "409": errorResponse("receiver_not_configured, external_ref_conflict"),
            "429": errorResponse("rate_limited"),
            "503": errorResponse("busy_try_again_later"),
          },
        },
        get: {
          summary: "ค้นหารายการจาก externalRef",
          parameters: [{ name: "externalRef", in: "query", required: true, schema: { type: "string" } }],
          responses: { "200": ok("สำเร็จ", "DepositStatus"), "401": unauthorized, "404": errorResponse("ไม่พบรายการ") },
        },
      },
      "/api/deposits/{id}": {
        get: {
          summary: "ดูสถานะรายการฝาก",
          parameters: [idParam],
          responses: { "200": ok("สำเร็จ", "DepositStatus"), "401": unauthorized, "404": errorResponse("ไม่พบรายการ") },
        },
      },
      "/api/deposits/{id}/cancel": {
        post: {
          summary: "ยกเลิกรายการที่ยังรอชำระ",
          parameters: [idParam],
          responses: {
            "200": ok("ยกเลิกแล้ว", "DepositStatus"),
            "401": unauthorized,
            "404": errorResponse("ไม่พบรายการ"),
            "409": errorResponse("already_paid, not_cancellable"),
          },
        },
      },
      "/api/withdrawals": {
        post: {
          summary: "สร้างคำขอถอนเครดิต (scope withdrawals:write)",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["userId", "amountBaht"],
                  properties: {
                    userId: { type: "integer" },
                    amountBaht: { type: "number" },
                    externalRef: { type: "string", example: "WD-77" },
                  },
                },
              },
            },
          },
          responses: {
            "201": ok("สร้างคำขอใหม่", "Withdrawal"),
            "200": ok("พบคำขอเดิมจาก externalRef", "Withdrawal"),
            "400": errorResponse("invalid_amount, amount_out_of_range"),
            "401": unauthorized,
            "404": errorResponse("user_not_found"),
            "409": errorResponse("disabled, insufficient_balance"),
          },
        },
        get: {
          summary: "รายการคำขอถอน (scope withdrawals:read)",
          parameters: [{ name: "status", in: "query", schema: { type: "string" } }],
          responses: { "200": { description: "สำเร็จ" }, "401": unauthorized },
        },
      },
      "/api/withdrawals/{id}": {
        get: {
          summary: "ดูสถานะคำขอถอน",
          parameters: [idParam],
          responses: { "200": ok("สำเร็จ", "Withdrawal"), "401": unauthorized, "404": errorResponse("ไม่พบคำขอ") },
        },
      },
      "/api/withdrawals/{id}/cancel": {
        post: {
          summary: "ยกเลิกคำขอถอนที่ยัง pending (คืนเครดิต)",
          parameters: [idParam],
          responses: {
            "200": ok("ยกเลิกแล้ว", "Withdrawal"),
            "401": unauthorized,
            "404": errorResponse("ไม่พบคำขอ"),
            "409": errorResponse("invalid_state"),
          },
        },
      },
      "/api/sandbox/deposits/{id}/pay": {
        post: {
          summary: "จำลองว่าลูกค้าโอนเงินแล้ว (test key เท่านั้น, scope deposits:write)",
          parameters: [idParam],
          responses: {
            "200": ok("รายการเป็น paid และส่ง webhook แล้ว", "DepositStatus"),
            "401": unauthorized,
            "403": errorResponse("sandbox_only: เรียกด้วย key จริง"),
            "404": errorResponse("ไม่พบรายการ"),
            "409": errorResponse("not_pending"),
          },
        },
      },
      "/api/sandbox/users/{id}/credit": {
        post: {
          summary: "เติมเครดิตทดสอบให้ผู้ใช้ (test key เท่านั้น, scope users:write)",
          parameters: [idParam],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["amountBaht"],
                  properties: { amountBaht: { type: "number", example: 1000 } },
                },
              },
            },
          },
          responses: {
            "200": {
              description: "เครดิตคงเหลือหลังเติม",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: { userId: { type: "integer" }, balance: { type: "string", example: "1000.00" } },
                  },
                },
              },
            },
            "400": errorResponse("invalid_amount"),
            "401": unauthorized,
            "403": errorResponse("sandbox_only"),
            "404": errorResponse("ไม่พบผู้ใช้"),
          },
        },
      },
      "/api/sandbox/withdrawals/{id}/{action}": {
        post: {
          summary: "จำลองทีมงานจัดการคำขอถอน (test key เท่านั้น, scope withdrawals:write)",
          parameters: [
            idParam,
            {
              name: "action",
              in: "path",
              required: true,
              schema: { type: "string", enum: ["approve", "pay", "reject"] },
            },
          ],
          responses: {
            "200": ok("คำขอถอนหลังทำรายการ", "Withdrawal"),
            "401": unauthorized,
            "403": errorResponse("sandbox_only"),
            "404": errorResponse("ไม่พบคำขอหรือ action ไม่ถูกต้อง"),
            "409": errorResponse("invalid_state"),
          },
        },
      },
      "/api/webhooks/bank": {
        post: {
          summary: "ส่งข้อความธนาคารเข้าระบบ (scope bank:ingest) — วิธีสำรอง/ส่งต่อจากเครื่องอื่น",
          description:
            "แนบ header x-signature = HMAC-SHA256 (hex) ของ body ดิบด้วย Webhook secret ของร้าน ส่ง eventId เดิมซ้ำได้ ระบบตอบ result: duplicate ไม่เติมซ้ำ ถ้ามีเวลาที่ข้อความเกิดจริงให้ส่ง occurredAt เพื่อให้จับคู่กับรายการที่เปิดอยู่ ณ เวลานั้น",
          parameters: [{ name: "x-signature", in: "header", required: true, schema: { type: "string" } }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["eventId", "text"],
                  properties: {
                    eventId: { type: "string", maxLength: 200, description: "รหัสไม่ซ้ำของข้อความ ใช้กันเติมซ้ำ" },
                    text: {
                      type: "string",
                      maxLength: 1000,
                      example: "บัญชีหลัก(xxx-x-x1233-x) ฝาก/รับเงิน 100.37 บาท (รับโอนเงิน)",
                    },
                    occurredAt: { type: "string", format: "date-time", description: "หรือ epoch ms ภายใน 7 วัน" },
                    receiverId: { type: "integer", description: "ไม่ส่ง = หาบัญชีจากเลขท้ายในข้อความ" },
                    sender: {
                      type: "object",
                      properties: {
                        name: { type: "string" },
                        bank: { type: "string" },
                        accountMask: { type: "string" },
                      },
                    },
                  },
                },
              },
            },
          },
          responses: {
            "200": {
              description: "result: matched, duplicate, unmatched, ignored, unparsed, withdrawal_paid",
              content: {
                "application/json": { schema: { type: "object", properties: { result: { type: "string" } } } },
              },
            },
            "400": errorResponse("invalid_json, invalid_payload"),
            "401": errorResponse("unauthorized, bad_signature"),
            "404": errorResponse("receiver_not_found"),
            "409": errorResponse("receiver_ambiguous"),
            "413": errorResponse("payload_too_large (เกิน 64 KB)"),
          },
        },
      },
    },
    webhooks: {
      "deposit.paid": {
        post: {
          summary: "แจ้งเมื่อชำระสำเร็จ (ระบบเรียก callbackUrl ของคุณ)",
          description:
            "header x-signature คือ HMAC-SHA256 (hex) ของ body ดิบ โดยใช้ Webhook secret ของร้าน ตอบ 2xx เมื่อรับแล้ว ไม่เช่นนั้นลองใหม่สูงสุด 8 ครั้ง",
          requestBody: {
            required: true,
            content: { "application/json": { schema: { $ref: "#/components/schemas/DepositPaidEvent" } } },
          },
          responses: { "200": { description: "รับแล้ว (2xx ใดๆ)" } },
        },
      },
    },
    components: {
      securitySchemes: { bearerAuth: { type: "http", scheme: "bearer" } },
      schemas: {
        Error: errorSchema,
        DepositStatus: depositStatus,
        DepositCreated: depositCreated,
        User: user,
        UserCreated: userCreated,
        DepositPaidEvent: depositPaidEvent,
        Withdrawal: withdrawal,
      },
    },
  };
}
