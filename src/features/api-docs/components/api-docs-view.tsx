import type { ReactNode } from "react";
import { headers } from "next/headers";
import { requireMerchant } from "@/features/auth/services/merchant-session.service";
import { BANKS } from "@/features/banks/constants/banks.constants";
import { PageTitle } from "@/shared/ui/panel";
import {
  BASE,
  CHECKLIST,
  ENDPOINTS,
  SANDBOX_ENDPOINTS,
  ERRORS,
  EXAMPLE_CHECKOUT,
  EXAMPLE_POLL,
  FAQ,
  HOOK_BODY,
  HOOK_FIELDS,
  TOC,
  VERIFY_NODE,
  VERIFY_PHP,
  VERIFY_PY,
  type EndpointDoc,
  type Field,
} from "../constants/docs-content";

const withBase = (text: string, base: string) => text.replaceAll(BASE, base);

function Code({ children, label }: { children: string; label?: string }) {
  return (
    <div className="overflow-hidden rounded-2xl bg-(--code-bg) ring-1 ring-black/[0.07]">
      {label && (
        <div className="border-b border-black/10 px-4 py-2 text-[11px] tracking-wide text-black/45">{label}</div>
      )}
      <pre className="overflow-x-auto p-4 font-mono text-[13px] leading-relaxed text-black/85">
        <code>{children}</code>
      </pre>
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6 space-y-4">
      <h2 className="border-b border-black/[0.06] pb-2 text-lg font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

function P({ children }: { children: ReactNode }) {
  return <p className="text-sm leading-relaxed text-black/70">{children}</p>;
}

function I({ children }: { children: ReactNode }) {
  return <code className="rounded-md bg-black/[0.05] px-1.5 py-0.5 font-mono text-[13px]">{children}</code>;
}

function FieldTable({ fields }: { fields: Field[] }) {
  return (
    <ul className="divide-y divide-black/[0.06] rounded-2xl ring-1 ring-black/[0.06]">
      {fields.map((f) => (
        <li key={f.name} className="grid gap-1 px-4 py-3 text-sm sm:grid-cols-[170px_1fr] sm:gap-4">
          <div className="flex flex-wrap items-center gap-x-2">
            <span className="font-mono text-[13px] font-medium">{f.name}</span>
            <span className="text-xs text-black/40">{f.type}</span>
            {f.required && <span className="text-xs text-rose-600">จำเป็น</span>}
          </div>
          <div className="text-black/60">{f.text}</div>
        </li>
      ))}
    </ul>
  );
}

function ErrorTable({ rows }: { rows: [string, string, string][] }) {
  return (
    <ul className="divide-y divide-black/[0.06] rounded-2xl ring-1 ring-black/[0.06]">
      {rows.map(([status, code, text]) => (
        <li key={status + code} className="grid gap-1 px-4 py-3 text-sm sm:grid-cols-[minmax(0,320px)_1fr] sm:gap-4">
          <span className="font-mono text-[13px] break-words">
            <span className="mr-2 text-black/40">{status}</span>
            {code}
          </span>
          <span className="text-black/60">{text}</span>
        </li>
      ))}
    </ul>
  );
}

function Endpoint({ doc, base }: { doc: EndpointDoc; base: string }) {
  return (
    <div id={doc.id} className="scroll-mt-6 space-y-3 rounded-2xl p-5 ring-1 ring-black/[0.08]">
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="rounded-md bg-ink px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
          {doc.method}
        </span>
        <span className="font-mono text-sm">{doc.path}</span>
      </div>
      <h3 className="text-base font-semibold">{doc.title}</h3>
      <P>{doc.text}</P>
      {doc.params && (
        <div className="space-y-2">
          <div className="text-xs font-medium text-black/50">พารามิเตอร์</div>
          <FieldTable fields={doc.params} />
        </div>
      )}
      <Code label="ตัวอย่างคำขอ">{withBase(doc.request, base)}</Code>
      <Code label={`ตัวอย่างผลลัพธ์ · ${doc.status}`}>{doc.response}</Code>
      <div className="space-y-2">
        <div className="text-xs font-medium text-black/50">ข้อผิดพลาดที่เป็นไปได้</div>
        <ErrorTable rows={doc.errors} />
      </div>
    </div>
  );
}

export async function ApiDocsView() {
  await requireMerchant();
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  const base = host ? `${protocol}://${host}` : BASE;
  return (
    <>
      <PageTitle title="API Docs" subtitle="ให้เว็บร้านค้าของคุณเชื่อมต่อเพื่อรับเงินเข้าบัญชีที่ตั้งไว้ในหน้าตั้งค่า" />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_200px]">
        <article className="min-w-0 space-y-12 rounded-2xl bg-white p-6 shadow-soft ring-1 ring-black/[0.06] sm:p-8">
          <Section id="overview" title="ภาพรวม">
            <P>
              API นี้ให้เว็บหรือแอปของคุณรับเงินโอนธนาคารแบบอัตโนมัติ คุณขอยอดโอนจากระบบ ลูกค้าโอนเข้าบัญชีร้านตามยอดนั้น
              ระบบอ่านเงินเข้าแล้วจับคู่เอง จากนั้นแจ้งกลับเว็บคุณทาง webhook โดยไม่ต้องตรวจสลิปด้วยมือ
            </P>
            <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-black/70">
              <li>
                Base URL: <I>{base}</I>
              </li>
              <li>
                ส่งและรับเป็น JSON (<I>Content-Type: application/json</I>) เสมอ
              </li>
              <li>ยอดเงินใน response เป็นสตริงบาท ทศนิยม 2 ตำแหน่ง เช่น &quot;100.37&quot;</li>
              <li>เวลาทั้งหมดเป็น ISO 8601 แบบ UTC</li>
              <li>เรียกจากเซิร์ฟเวอร์ของคุณเท่านั้น ห้ามเรียกจากเบราว์เซอร์ของลูกค้า</li>
              <li>
                สเปก OpenAPI 3.1:{" "}
                <a className="underline underline-offset-4" href="/api/openapi.json">
                  /api/openapi.json
                </a>{" "}
                นำเข้า Postman หรือ Swagger ได้
              </li>
            </ul>
          </Section>

          <Section id="quickstart" title="เริ่มต้นใช้งาน">
            <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-black/70">
              <li>
                ตั้งบัญชีรับเงินของร้านที่หน้า <I>ตั้งค่า</I> และเชื่อมต่อ Payment ให้สถานะเป็น &quot;ทำงานปกติ&quot;
              </li>
              <li>
                ไปหน้า <I>API Key</I> สร้าง key แล้วเก็บไว้ใน environment ของเว็บคุณ (เช่น <I>GATEWAY_API_KEY</I>) พร้อมคัดลอก{" "}
                <I>Webhook secret</I> เก็บเป็น <I>GATEWAY_WEBHOOK_SECRET</I> ไว้ตรวจลายเซ็น webhook
              </li>
              <li>
                เมื่อลูกค้าสมัครในเว็บคุณ เรียก <I>POST /api/users</I> แล้วเก็บ id ที่ได้
              </li>
              <li>
                เมื่อลูกค้ากดจ่าย เรียก <I>POST /api/deposits</I> พร้อม externalRef และ callbackUrl
              </li>
              <li>
                แสดง <I>payAmount</I> และ <I>payTo</I> ให้ลูกค้าโอนตามนั้น
              </li>
              <li>
                รับ webhook <I>deposit.paid</I> แล้วปล่อยสินค้าหรือเติมเครดิตในเว็บคุณ
              </li>
            </ol>
          </Section>

          <Section id="auth" title="การยืนยันตัวตน">
            <P>
              ทุก endpoint ใต้ <I>/api/users</I> และ <I>/api/deposits</I> ต้องแนบ header ต่อไปนี้ ค่า key สร้างได้ที่หน้า{" "}
              <I>API Key</I> ในหลังบ้านของคุณ เห็นเต็มครั้งเดียวตอนสร้าง ระบบเก็บแบบแฮช
            </P>
            <Code>{`Authorization: Bearer <API_KEY>`}</Code>
            <P>
              key ผูกกับร้านของคุณ จึงเห็นและแก้ได้เฉพาะข้อมูลร้านตัวเอง ไม่แนบหรือ key ผิดหรือถูกยกเลิกจะได้ <I>401 unauthorized</I>{" "}
              ถ้าสงสัยว่า key รั่ว ให้ยกเลิกแล้วสร้างใหม่ที่หน้า API Key ได้ทันที
            </P>
          </Section>

          <Section id="concepts" title="แนวคิดสำคัญ">
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">วิธีจับคู่เงินเข้ากับรายการ (matchBy)</h3>
              <P>
                ระบบแยกว่าเงินที่เข้ามาเป็นของรายการไหนได้สองแบบ แอดมินเป็นคนกำหนดตามธนาคารของบัญชีรับเงิน และ response
                ตอนสร้างรายการมีฟิลด์ <I>matchBy</I> บอกว่าใช้แบบไหน
              </P>
              <ul className="divide-y divide-black/[0.06] rounded-2xl ring-1 ring-black/[0.06]">
                <li className="grid gap-1 px-4 py-3 text-sm sm:grid-cols-[120px_1fr] sm:gap-4">
                  <span className="font-mono text-[13px] font-medium">amount</span>
                  <span className="text-black/60">
                    ใช้ยอดเศษสตางค์ที่ไม่ซ้ำ เมื่อขอ 100 บาท ระบบบวก 1 ถึง 99 สตางค์ที่ยังไม่มีใครใช้ เช่น 100.37 ลูกค้าต้องโอนตรงทุกสตางค์
                  </span>
                </li>
                <li className="grid gap-1 px-4 py-3 text-sm sm:grid-cols-[120px_1fr] sm:gap-4">
                  <span className="font-mono text-[13px] font-medium">sender</span>
                  <span className="text-black/60">
                    ใช้ตัวตนผู้โอน (ปัจจุบันเมื่อบัญชีรับเงินเป็นกรุงไทยหรือไทยพาณิชย์) ยอดเท่าที่ขอ ไม่มีเศษสตางค์ แต่ต้องโอนจากบัญชีธนาคารที่ตรงกับชื่อ
                    ธนาคาร และเลขท้ายบัญชีที่ส่งตอน POST /api/users ถ้าไม่ตรง รายการจะไม่ถูกจับคู่อัตโนมัติและไปรอแอดมินตรวจ
                  </span>
                </li>
              </ul>
              <P>ให้บอกลูกค้าให้ตรงกับ matchBy: แบบ amount เน้นย้ำให้โอนตรงยอด แบบ sender เน้นย้ำให้โอนจากบัญชีที่ลงทะเบียนไว้</P>
            </div>
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">สถานะของรายการ</h3>
              <ul className="divide-y divide-black/[0.06] rounded-2xl ring-1 ring-black/[0.06]">
                {[
                  ["pending", "รอลูกค้าโอน (อายุ 15 นาที)"],
                  ["paid", "ได้รับเงินแล้ว เครดิตผู้ใช้เพิ่มแล้ว และส่ง webhook"],
                  ["expired", "เลยเวลาโดยไม่มีเงินเข้า"],
                  ["cancelled", "ถูกยกเลิกก่อนชำระ"],
                ].map(([k, v]) => (
                  <li key={k} className="grid gap-1 px-4 py-3 text-sm sm:grid-cols-[120px_1fr] sm:gap-4">
                    <span className="font-mono text-[13px] font-medium">{k}</span>
                    <span className="text-black/60">{v}</span>
                  </li>
                ))}
              </ul>
              <P>สถานะเปลี่ยนทางเดียว pending ไปเป็น paid, expired หรือ cancelled แล้วจบ ไม่เปลี่ยนกลับ</P>
            </div>
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">กันสร้างรายการซ้ำด้วย externalRef</h3>
              <P>
                ถ้าส่ง externalRef เดิมพร้อม userId และ amountBaht เดิม ระบบคืนรายการเดิมให้ (HTTP 200) ไม่สร้างใหม่
                ปลอดภัยที่จะลองส่งซ้ำเมื่อเน็ตสะดุด ถ้าส่งข้อมูลต่างจากเดิมจะได้ <I>409 external_ref_conflict</I>
              </P>
            </div>
          </Section>

          <Section id="endpoints" title="Endpoints">
            <ul className="grid gap-1.5 text-sm sm:grid-cols-2">
              {ENDPOINTS.map((e) => (
                <li key={e.id}>
                  <a href={`#${e.id}`} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-black/[0.04]">
                    <span className="w-11 rounded bg-black/[0.06] py-0.5 text-center font-mono text-[10px] font-semibold">
                      {e.method}
                    </span>
                    <span className="truncate font-mono text-[12px] text-black/70">{e.path}</span>
                  </a>
                </li>
              ))}
            </ul>
            <div className="space-y-5">
              {ENDPOINTS.map((e) => (
                <Endpoint key={e.id} doc={e} base={base} />
              ))}
            </div>
          </Section>

          <Section id="webhook" title="Webhook">
            <P>
              ระบบส่ง <I>POST</I> ไปยัง <I>callbackUrl</I> ของรายการ (เฉพาะ deposit.paid) และไปยังทุก endpoint ที่ตั้งไว้ที่หน้า{" "}
              <I>Webhook</I> ของหลังบ้าน ตามเหตุการณ์ที่เลือก (แต่ละ endpoint มี secret ของตัวเอง กดส่งทดสอบและดูประวัติการส่ง
              ส่งซ้ำได้ที่หน้าเดียวกัน) ปกติถึงภายในไม่กี่วินาที ส่วนรายการหมดอายุไม่มี webhook ให้ใช้ GET ดูสถานะ
            </P>
            <Code label="Body">{HOOK_BODY}</Code>
            <FieldTable fields={HOOK_FIELDS} />
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Headers</h3>
              <FieldTable
                fields={[
                  { name: "Content-Type", type: "header", text: "application/json" },
                  {
                    name: "x-signature",
                    type: "header",
                    text: "HMAC-SHA256 (hex) ของ body ดิบ ใช้ secret ของ endpoint (หรือ Webhook secret ของร้านสำหรับ callbackUrl) เป็นกุญแจ ต้องคำนวณจาก body ดิบก่อน parse JSON",
                  },
                  { name: "x-event", type: "header", text: "ชื่อเหตุการณ์ เช่น deposit.paid" },
                  { name: "x-delivery-id", type: "header", text: "รหัสการส่งครั้งนี้ ใช้อ้างอิงเมื่อติดต่อทีมงาน" },
                ]}
              />
            </div>
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">ที่ฝั่งคุณต้องทำ</h3>
              <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-black/70">
                <li>ตรวจลายเซ็นก่อนเสมอ ไม่ตรงให้ตอบ 401 และไม่ทำอะไรกับออเดอร์</li>
                <li>ตอบ HTTP 2xx เมื่อรับสำเร็จ ระบบรอคำตอบไม่เกิน 10 วินาที</li>
                <li>ระบบไม่ตาม redirect (3xx ถือว่าไม่สำเร็จ) ให้ callbackUrl ชี้ตรงถึงปลายทาง</li>
                <li>อาจได้รับซ้ำ ให้ใช้ depositId หรือ externalRef กันการประมวลผลซ้ำ</li>
              </ul>
            </div>
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">การลองใหม่</h3>
              <P>
                ถ้าตอบไม่ใช่ 2xx, หมดเวลา หรือเชื่อมต่อไม่ได้ ระบบลองใหม่สูงสุดรวม 8 ครั้ง ห่างกัน 30 วินาที, 1, 2, 4, 8, 16 และ 32
                นาทีตามลำดับ หลังครบ 8 ครั้งจะหยุดส่ง คุณยังเรียก GET ดูสถานะรายการได้ตลอด
              </P>
            </div>
            <div className="space-y-3">
              <h3 className="text-sm font-semibold">ตัวอย่างตรวจลายเซ็น</h3>
              <Code label="Node.js (Next.js route handler)">{VERIFY_NODE}</Code>
              <Code label="PHP">{VERIFY_PHP}</Code>
              <Code label="Python (Flask)">{VERIFY_PY}</Code>
            </div>
          </Section>

          <Section id="sandbox" title="โหมดทดสอบ (Sandbox)">
            <P>
              ทดสอบการเชื่อมต่อได้โดยไม่ใช้เงินจริง: เปิดที่เมนู <I>Sandbox</I> ในหลังบ้านเพื่อรับ <I>test API key</I> (ขึ้นต้นด้วย{" "}
              <I>pgk_test_</I>) ใช้ได้กับ endpoint ทุกตัวข้างต้นเหมือนของจริงทุกอย่าง แต่ข้อมูลแยกขาดจากร้านจริง ไม่นับในรายงาน
              และไม่มีทางไปแตะข้อมูลจริง ส่วนการ “โอนเงิน” ให้เรียก endpoint จำลองด้านล่าง
            </P>
            <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-black/70">
              <li>ตั้ง webhook สำหรับทดสอบแยกในหน้า Sandbox ส่งเหตุการณ์ตัวอย่างและกดส่งซ้ำได้</li>
              <li>
                ทุก webhook มีฟิลด์ <I>livemode</I> เป็น false เมื่อมาจากโหมดทดสอบ (ของจริงเป็น true)
              </li>
              <li>ล้างข้อมูลทดสอบทั้งหมดได้ทุกเมื่อ test key ยังใช้ต่อได้</li>
              <li>
                มีตัวอย่าง SDK (Node.js, PHP, Python) ในโฟลเดอร์ <I>sdk/</I> ของ project
              </li>
            </ul>
            <div className="space-y-6">
              {SANDBOX_ENDPOINTS.map((e) => (
                <Endpoint key={e.id} doc={e} base={base} />
              ))}
            </div>
          </Section>

          <Section id="example" title="ตัวอย่างครบวงจร">
            <P>ลำดับที่แนะนำ: สร้างรายการ แสดงยอดให้ลูกค้า รอ webhook เป็นหลัก และใช้การถามสถานะเป็นตัวเสริมในหน้าชำระเงิน</P>
            <Code label="สร้างรายการฝาก (Node.js)">{withBase(EXAMPLE_CHECKOUT, base)}</Code>
            <Code label="ถามสถานะ (ไม่บังคับ)">{withBase(EXAMPLE_POLL, base)}</Code>
          </Section>

          <Section id="banks" title="รหัสธนาคาร">
            <P>ใช้เป็นค่า bank ตอนสร้างผู้ใช้</P>
            <ul className="grid gap-px overflow-hidden rounded-2xl bg-black/[0.06] text-sm ring-1 ring-black/[0.06] sm:grid-cols-3">
              {BANKS.map((b) => (
                <li key={b.code} className="flex items-center justify-between gap-3 bg-white px-4 py-2.5">
                  <span className="font-mono text-[13px] font-medium">{b.code}</span>
                  <span className="truncate text-black/50">{b.name}</span>
                </li>
              ))}
            </ul>
          </Section>

          <Section id="errors" title="รหัสข้อผิดพลาด">
            <P>
              เมื่อผิดพลาด response เป็น <I>{`{ "error": "รหัส" }`}</I> พร้อม HTTP status ที่เหมาะสม ให้ตัดสินใจจาก status และค่า
              error ไม่ใช่ข้อความ
            </P>
            <ErrorTable rows={ERRORS} />
          </Section>

          <Section id="checklist" title="ก่อนขึ้นใช้งานจริง">
            <ul className="space-y-2">
              {CHECKLIST.map((c) => (
                <li key={c} className="flex gap-3 text-sm leading-relaxed text-black/70">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-black/30" />
                  {c}
                </li>
              ))}
            </ul>
          </Section>

          <Section id="faq" title="คำถามที่พบบ่อย">
            <div className="space-y-4">
              {FAQ.map(([q, a]) => (
                <div key={q} className="space-y-1">
                  <h3 className="text-sm font-semibold">{q}</h3>
                  <P>{a}</P>
                </div>
              ))}
            </div>
          </Section>
        </article>

        <nav className="sticky top-6 hidden xl:block" aria-label="สารบัญ">
          <div className="mb-2 px-3 text-xs font-medium text-black/40">ในหน้านี้</div>
          <ul className="space-y-0.5 border-l border-black/[0.08] text-sm">
            {TOC.map(([id, label]) => (
              <li key={id}>
                <a href={`#${id}`} className="block px-3 py-1 text-black/55 transition hover:text-ink">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </>
  );
}
