# Payment Gateway

ระบบรับเงินฝากอัตโนมัติผ่านการโอนเงินธนาคาร สร้างด้วย Next.js, TypeScript, PostgreSQL

ลูกค้าสมัครและกดฝากเงิน ระบบออกยอดโอนที่ไม่ซ้ำ (เศษสตางค์) เมื่อเงินเข้าบัญชีร้านและข้อความแจ้งเตือนจากธนาคารถูกส่งเข้ามา ระบบจับคู่ยอด เติมเครดิต และบันทึกบัญชีแยกประเภทให้อัตโนมัติ

## โครงสร้างโปรเจกต์

```
src/
  app/                    เส้นทาง (pages, layouts, route handlers) เท่านั้น
  config/                 env และค่าคงที่ของระบบ
  shared/                 โค้ดกลางที่ไม่ผูกกับฟีเจอร์
    db/                   pool, schema, transaction
    security/             HMAC, hash รหัสผ่าน
    ui/                   ปุ่ม สไตล์ โครงหน้า
    utils/                ฟังก์ชันเงิน/วันที่
  features/
    <feature>/
      models/             ชนิดข้อมูลของโดเมน
      requests/           ชนิดข้อมูลขาเข้า (body, input)
      responses/          ชนิดข้อมูลขาออก และตัวแปลงเป็น response
      validators/         ตรวจและทำความสะอาดข้อมูลขาเข้า
      services/           ตรรกะธุรกิจและการเข้าถึงฐานข้อมูล
      actions/            Server Actions
      components/         UI ของฟีเจอร์
      constants/          ค่าคงที่เฉพาะฟีเจอร์
      index.ts            public API ของฟีเจอร์
  instrumentation.ts      เริ่มตัวอ่านเงินเข้าจาก LINE ตอนเซิร์ฟเวอร์เริ่มทำงาน
```

| ฟีเจอร์         | หน้าที่                                                                 |
| ------------- | -------------------------------------------------------------------- |
| `auth`        | session แอดมิน/ลูกค้า, ล็อกอิน, สมัครสมาชิก, ตรวจ API key และลายเซ็น webhook |
| `users`       | บัญชีลูกค้าและเครดิตคงเหลือ                                                |
| `deposits`    | คำขอฝากเงินและยอดโอนที่ไม่ซ้ำ                                             |
| `callbacks`   | ส่ง webhook แจ้งเว็บภายนอกเมื่อชำระสำเร็จ พร้อมลองใหม่                       |
| `api-docs`    | หน้าเอกสาร API และสเปก OpenAPI                                        |
| `bank-events` | แยกข้อความธนาคาร จับคู่ยอด เติมเครดิต                                      |
| `banks`       | รายชื่อธนาคาร                                                          |
| `settings`    | บัญชีผู้รับเงินของร้าน                                                      |
| `line`        | อ่านเงินเข้าจาก LINE OA ของธนาคาร                                       |
| `wallet`      | หน้ากระเป๋าเงินของลูกค้า                                                  |
| `admin`       | หน้าภาพรวมและโครงหลังบ้าน                                               |

## การติดตั้ง

```bash
npm install
cp .env.example .env.local
npm run dev
```

| ตัวแปร                 | คำอธิบาย                                             |
| --------------------- | --------------------------------------------------- |
| `DATABASE_URL`        | การเชื่อมต่อ PostgreSQL ตารางถูกสร้างอัตโนมัติ              |
| `ADMIN_PASSWORD`      | รหัสผ่านเข้าหลังบ้าน `/admin`                            |
| `SESSION_SECRET`      | คีย์เซ็น cookie ของ session (สุ่มให้ยาว)                  |
| `BACKEND_API_KEY`     | Bearer token สำหรับ `/api/users` และ `/api/deposits` |
| `BANK_WEBHOOK_SECRET` | คีย์ HMAC-SHA256 สำหรับ `/api/webhooks/bank`           |
| `LINE_POLLER`         | ตั้งเป็น `off` เพื่อปิดตัวอ่าน LINE (ไม่บังคับ)                |

## API

ทุกเส้นทางใต้ `/api/users` และ `/api/deposits` ต้องแนบ `Authorization: Bearer <BACKEND_API_KEY>`

| Method | Path                         | คำอธิบาย                                                                    |
| ------ | ---------------------------- | -------------------------------------------------------------------------- |
| POST   | `/api/users`                 | สร้างผู้ใช้                                                                    |
| GET    | `/api/users/:id`             | ดูเครดิตคงเหลือ                                                               |
| POST   | `/api/deposits`              | สร้างคำขอฝาก (รองรับ `externalRef`, `callbackUrl`) คืนยอดที่ต้องโอนและบัญชีปลายทาง |
| GET    | `/api/deposits?externalRef=` | ค้นหารายการจากเลขอ้างอิงของผู้เรียก                                              |
| GET    | `/api/deposits/:id`          | ดูสถานะ `pending`, `paid`, `expired`, `cancelled`                           |
| POST   | `/api/deposits/:id/cancel`   | ยกเลิกรายการที่ยังรอชำระ (409 ถ้าชำระแล้วหรือสิ้นสุดแล้ว)                             |
| POST   | `/api/webhooks/bank`         | รับข้อความธนาคาร แนบ `x-signature` เป็น HMAC-SHA256 ของ body                  |

เอกสารสำหรับผู้เชื่อมต่ออยู่ที่ `/admin/docs` และสเปก OpenAPI ที่ `/api/openapi.json` เมื่อรายการที่มี `callbackUrl` ชำระสำเร็จ ระบบ POST `deposit.paid` ไปที่ URL นั้น เซ็นด้วย HMAC-SHA256 ของ body โดยใช้ `BACKEND_API_KEY` (header `x-signature`) และลองใหม่สูงสุด 8 ครั้ง

## การเชื่อมต่อ LINE

เปิดหน้า `/admin/settings` วาง cURL ของ request `getRecentMessagesV2` จากแชตธนาคารใน LINE แล้วกดเชื่อมต่อ ต้องทำซ้ำเมื่อ token หมดอายุ (ประมาณทุก 7 วัน) หน้าตั้งค่าแสดงสถานะและวันหมดอายุ

## คำสั่ง

| คำสั่ง                | คำอธิบาย                |
| ------------------- | ---------------------- |
| `npm run dev`       | รันโหมดพัฒนา             |
| `npm run build`     | build สำหรับ production |
| `npm run typecheck` | ตรวจชนิดข้อมูล            |
| `npm run lint`      | ตรวจโค้ดด้วย ESLint      |
| `npm run format`    | จัดรูปแบบโค้ดด้วย Prettier |
