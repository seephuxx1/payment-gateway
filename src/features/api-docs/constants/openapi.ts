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

const depositCreated = {
  type: "object",
  properties: {
    id: { type: "integer", example: 12 },
    externalRef: { type: ["string", "null"], example: "ORDER-1001" },
    matchBy: { type: "string", enum: ["amount", "sender"] },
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
            "201": ok("สร้างสำเร็จ", "User"),
            "400": errorResponse("ข้อมูลไม่ถูกต้อง"),
            "409": errorResponse("account_already_registered"),
          },
        },
      },
      "/api/users/{id}": {
        get: {
          summary: "ดูเครดิตคงเหลือ",
          parameters: [idParam],
          responses: { "200": ok("สำเร็จ", "User"), "404": errorResponse("ไม่พบผู้ใช้") },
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
                    amountBaht: { type: "integer", minimum: 10, maximum: 50000 },
                    externalRef: { type: "string", pattern: "^[\\w.:-]{1,64}$", example: "ORDER-1001" },
                    callbackUrl: { type: "string", format: "uri", example: "https://shop.example.com/hooks/pay" },
                  },
                },
              },
            },
          },
          responses: {
            "201": ok("สร้างรายการใหม่", "DepositCreated"),
            "200": ok("พบรายการเดิมจาก externalRef", "DepositCreated"),
            "400": errorResponse("invalid_amount, amount_out_of_range, invalid_external_ref, invalid_callback_url"),
            "404": errorResponse("user_not_found"),
            "409": errorResponse("receiver_not_configured, external_ref_conflict"),
            "503": errorResponse("busy_try_again_later"),
          },
        },
        get: {
          summary: "ค้นหารายการจาก externalRef",
          parameters: [{ name: "externalRef", in: "query", required: true, schema: { type: "string" } }],
          responses: { "200": ok("สำเร็จ", "DepositStatus"), "404": errorResponse("ไม่พบรายการ") },
        },
      },
      "/api/deposits/{id}": {
        get: {
          summary: "ดูสถานะรายการฝาก",
          parameters: [idParam],
          responses: { "200": ok("สำเร็จ", "DepositStatus"), "404": errorResponse("ไม่พบรายการ") },
        },
      },
      "/api/deposits/{id}/cancel": {
        post: {
          summary: "ยกเลิกรายการที่ยังรอชำระ",
          parameters: [idParam],
          responses: {
            "200": ok("ยกเลิกแล้ว", "DepositStatus"),
            "404": errorResponse("ไม่พบรายการ"),
            "409": errorResponse("already_paid, not_cancellable"),
          },
        },
      },
    },
    components: {
      securitySchemes: { bearerAuth: { type: "http", scheme: "bearer" } },
      schemas: { Error: errorSchema, DepositStatus: depositStatus, DepositCreated: depositCreated, User: user },
    },
  };
}
