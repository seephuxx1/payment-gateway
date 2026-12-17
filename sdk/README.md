# ตัวอย่าง SDK

ไลบรารีเล็กๆ ไม่มี dependency ภายนอก สำหรับเรียก API ของระบบนี้ มีโฟลเดอร์ละภาษา:

| ภาษา        | ไฟล์                         | ตัวอย่าง              |
| ----------- | --------------------------- | ------------------- |
| Node.js 18+ | `node/payment-gateway.mjs`  | `node/example.mjs`  |
| PHP 8+      | `php/PaymentGateway.php`    | `php/example.php`   |
| Python 3.8+ | `python/payment_gateway.py` | `python/example.py` |

## ลองด้วยโหมดทดสอบ

1. เปิดเมนู **Sandbox** ในหลังบ้าน แล้วสร้าง test API key (ขึ้นต้นด้วย `pgk_test_`)
2. รันตัวอย่าง:

```bash
GATEWAY_URL=http://localhost:3000 GATEWAY_TEST_KEY=pgk_test_xxx node sdk/node/example.mjs
```

ตัวอย่างสร้างผู้ใช้และรายการฝาก แล้วเรียก `sandbox.payDeposit` เพื่อจำลองว่าลูกค้าโอนเงินแล้ว (ไม่ต้องโอนจริง)
`sandbox.*` ใช้ได้กับ test key เท่านั้น ถ้าใช้ key จริงจะได้ `403 sandbox_only`

## ตรวจลายเซ็น webhook

ทุกภาษามี `verifyWebhook` / `verify_webhook` ส่ง body ดิบ (ก่อน parse JSON) header `x-signature` และ secret ของ endpoint
ได้ event กลับมาถ้าลายเซ็นถูก ไม่ถูกได้ค่าว่าง (null/None) ฟิลด์ `livemode` เป็น `false` เมื่อมาจากโหมดทดสอบ
