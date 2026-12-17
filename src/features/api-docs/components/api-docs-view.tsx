import { headers } from "next/headers";
import { requireMerchant } from "@/features/auth/services/merchant-session.service";
import { BANKS } from "@/features/banks/constants/banks.constants";
import { PageTitle } from "@/shared/ui/panel";
import {
  BASE,
  CHECKLIST,
  ENDPOINTS,
  ERRORS,
  EXAMPLE_CHECKOUT,
  EXAMPLE_POLL,
  FAQ,
  HOOK_BODY,
  HOOK_FIELDS,
  SANDBOX_ENDPOINTS,
  TOC,
  VERIFY_NODE,
  VERIFY_PHP,
  VERIFY_PY,
} from "../constants/docs-content";
import { CodeBlock, CodeTabs, CopyChip } from "./docs-code";
import {
  Accordion,
  Callout,
  EndpointCard,
  EndpointIndex,
  ErrorList,
  FieldTable,
  H3,
  I,
  P,
  Section,
  Steps,
} from "./docs-parts";
import { DocsToc } from "./docs-toc";

const withBase = (text: string, base: string) => text.replaceAll(BASE, base);

const STATUS_PILL = {
  pending: "bg-amber-50 text-amber-700 ring-amber-600/15",
  paid: "bg-emerald-50 text-emerald-700 ring-emerald-600/15",
  expired: "bg-black/[0.05] text-black/55 ring-black/10",
  cancelled: "bg-black/[0.05] text-black/55 ring-black/10",
} as const;

const STATUSES: [keyof typeof STATUS_PILL, string][] = [
  ["pending", "รอลูกค้าโอน (อายุ 15 นาที)"],
  ["paid", "ได้รับเงินแล้ว เครดิตผู้ใช้เพิ่มแล้ว และส่ง webhook"],
  ["expired", "เลยเวลาโดยไม่มีเงินเข้า"],
  ["cancelled", "ถูกยกเลิกก่อนชำระ"],
];

export async function ApiDocsView() {
  await requireMerchant();
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  const base = host ? `${protocol}://${host}` : BASE;
  const n = (id: string) => TOC.findIndex(([key]) => key === id) + 1;

  return (
    <>
      <PageTitle title="API Docs" subtitle="ให้เว็บร้านค้าของคุณเชื่อมต่อเพื่อรับเงินเข้าบัญชีที่ตั้งไว้ในหน้าตั้งค่า" />

      <div className="grid items-start gap-10 xl:grid-cols-[minmax(0,1fr)_210px]">
        <DocsToc items={TOC} />
        <div className="min-w-0 space-y-16 xl:col-start-1 xl:row-start-1">
          <Section id="overview" index={n("overview")} title="ภาพรวม">
            <P>
              API นี้ให้เว็บหรือแอปของคุณรับเงินโอนธนาคารแบบอัตโนมัติ คุณขอยอดโอนจากระบบ ลูกค้าโอนเข้าบัญชีร้านตามยอดนั้น
              ระบบอ่านเงินเข้าแล้วจับคู่เอง จากนั้นแจ้งกลับเว็บคุณทาง webhook โดยไม่ต้องตรวจสลิปด้วยมือ
            </P>
            <div className="grid gap-3 sm:grid-cols-2">
              <CopyChip label="Base URL" value={base} />
              <CopyChip label="Authorization" value="Bearer <API_KEY>" />
              <div className="rounded-xl bg-black/[0.04] px-3.5 py-2.5 ring-1 ring-black/[0.06]">
                <span className="block text-[11px] text-black/45">รูปแบบ</span>
                <span className="block font-mono text-[13px] font-medium">JSON · เวลา ISO 8601 (UTC)</span>
              </div>
              <div className="rounded-xl bg-black/[0.04] px-3.5 py-2.5 ring-1 ring-black/[0.06]">
                <span className="block text-[11px] text-black/45">ยอดเงิน</span>
                <span className="block font-mono text-[13px] font-medium">สตริงบาท 2 ตำแหน่ง เช่น &quot;100.37&quot;</span>
              </div>
            </div>
            <Callout tone="warn" title="เรียกจากเซิร์ฟเวอร์ของคุณเท่านั้น">
              ห้ามเรียกจากเบราว์เซอร์หรือแอปของลูกค้า เพราะ API key จะรั่ว
            </Callout>
            <P>
              สเปก OpenAPI 3.1:{" "}
              <a className="font-medium text-ink underline underline-offset-4" href="/api/openapi.json">
                /api/openapi.json
              </a>{" "}
              นำเข้า Postman หรือ Swagger ได้
            </P>
          </Section>

          <Section id="quickstart" index={n("quickstart")} title="เริ่มต้นใช้งาน">
            <Steps
              items={[
                <>
                  ตั้งบัญชีรับเงินของร้านที่หน้า <I>ตั้งค่า</I> และเชื่อมต่อ Payment ให้สถานะเป็น &quot;ทำงานปกติ&quot;
                </>,
                <>
                  ไปหน้า <I>API Key</I> สร้าง key แล้วเก็บไว้ใน environment ของเว็บคุณ (เช่น <I>GATEWAY_API_KEY</I>) พร้อมคัดลอก{" "}
                  <I>Webhook secret</I> เก็บเป็น <I>GATEWAY_WEBHOOK_SECRET</I> ไว้ตรวจลายเซ็น webhook
                </>,
                <>
                  เมื่อลูกค้าสมัครในเว็บคุณ เรียก <I>POST /api/users</I> แล้วเก็บ id ที่ได้
                </>,
                <>
                  เมื่อลูกค้ากดจ่าย เรียก <I>POST /api/deposits</I> พร้อม externalRef และ callbackUrl
                </>,
                <>
                  แสดง <I>payAmount</I> และ <I>payTo</I> ให้ลูกค้าโอนตามนั้น
                </>,
                <>
                  รับ webhook <I>deposit.paid</I> แล้วปล่อยสินค้าหรือเติมเครดิตในเว็บคุณ
                </>,
              ]}
            />
          </Section>

          <Section id="auth" index={n("auth")} title="การยืนยันตัวตน">
            <P>
              ทุก endpoint ใต้ <I>/api/users</I> และ <I>/api/deposits</I> ต้องแนบ header ต่อไปนี้ ค่า key สร้างได้ที่หน้า{" "}
              <I>API Key</I> ในหลังบ้านของคุณ เห็นเต็มครั้งเดียวตอนสร้าง ระบบเก็บแบบแฮช
            </P>
            <CodeBlock label="Header" code="Authorization: Bearer <API_KEY>" />
            <P>
              key ผูกกับร้านของคุณ จึงเห็นและแก้ได้เฉพาะข้อมูลร้านตัวเอง ไม่แนบหรือ key ผิดหรือถูกยกเลิกจะได้ <I>401 unauthorized</I>{" "}
              ถ้าสงสัยว่า key รั่ว ให้ยกเลิกแล้วสร้างใหม่ที่หน้า API Key ได้ทันที
            </P>
          </Section>

          <Section id="concepts" index={n("concepts")} title="แนวคิดสำคัญ">
            <div className="space-y-3">
              <H3>วิธีจับคู่เงินเข้ากับรายการ (matchBy)</H3>
              <P>
                ระบบแยกว่าเงินที่เข้ามาเป็นของรายการไหนได้สองแบบ แอดมินเป็นคนกำหนดตามธนาคารของบัญชีรับเงิน และ response
                ตอนสร้างรายการมีฟิลด์ <I>matchBy</I> บอกว่าใช้แบบไหน
              </P>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-2xl p-5 ring-1 ring-black/10">
                  <span className="rounded-md bg-sky-50 px-2 py-0.5 font-mono text-xs font-bold text-sky-700 ring-1 ring-sky-600/20 ring-inset">
                    amount
                  </span>
                  <p className="mt-3 text-sm leading-relaxed text-black/65">
                    ใช้ยอดเศษสตางค์ที่ไม่ซ้ำ เมื่อขอ 100 บาท ระบบบวก 1 ถึง 99 สตางค์ที่ยังไม่มีใครใช้ เช่น 100.37 ลูกค้าต้องโอนตรงทุกสตางค์
                  </p>
                </div>
                <div className="rounded-2xl p-5 ring-1 ring-black/10">
                  <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-mono text-xs font-bold text-emerald-700 ring-1 ring-emerald-600/20 ring-inset">
                    sender
                  </span>
                  <p className="mt-3 text-sm leading-relaxed text-black/65">
                    ใช้ตัวตนผู้โอน (ปัจจุบันเมื่อบัญชีรับเงินเป็นกรุงไทยหรือไทยพาณิชย์) ยอดเท่าที่ขอ ไม่มีเศษสตางค์
                    แต่ต้องโอนจากบัญชีธนาคารที่ตรงกับชื่อธนาคาร และเลขท้ายบัญชีที่ส่งตอน POST /api/users ถ้าไม่ตรง
                    รายการจะไม่ถูกจับคู่อัตโนมัติและไปรอแอดมินตรวจ
                  </p>
                </div>
              </div>
              <P>ให้บอกลูกค้าให้ตรงกับ matchBy: แบบ amount เน้นย้ำให้โอนตรงยอด แบบ sender เน้นย้ำให้โอนจากบัญชีที่ลงทะเบียนไว้</P>
            </div>

            <div className="space-y-3">
              <H3>สถานะของรายการ</H3>
              <ul className="divide-y divide-black/[0.07] overflow-hidden rounded-2xl ring-1 ring-black/10">
                {STATUSES.map(([key, text]) => (
                  <li key={key} className="grid items-center gap-2 px-4 py-3 text-sm sm:grid-cols-[130px_1fr] sm:gap-4">
                    <span
                      className={`w-fit rounded-md px-2 py-0.5 font-mono text-xs font-semibold ring-1 ring-inset ${STATUS_PILL[key]}`}
                    >
                      {key}
                    </span>
                    <span className="text-black/65">{text}</span>
                  </li>
                ))}
              </ul>
              <P>สถานะเปลี่ยนทางเดียว pending ไปเป็น paid, expired หรือ cancelled แล้วจบ ไม่เปลี่ยนกลับ</P>
            </div>

            <div className="space-y-3">
              <H3>กันสร้างรายการซ้ำด้วย externalRef</H3>
              <P>
                ถ้าส่ง externalRef เดิมพร้อม userId และ amountBaht เดิม ระบบคืนรายการเดิมให้ (HTTP 200) ไม่สร้างใหม่
                ปลอดภัยที่จะลองส่งซ้ำเมื่อเน็ตสะดุด ถ้าส่งข้อมูลต่างจากเดิมจะได้ <I>409 external_ref_conflict</I>
              </P>
            </div>
          </Section>

          <Section id="endpoints" index={n("endpoints")} title="Endpoints">
            <EndpointIndex docs={ENDPOINTS} />
            <div className="space-y-6">
              {ENDPOINTS.map((doc) => (
                <EndpointCard key={doc.id} doc={doc} base={base} placeholder={BASE} />
              ))}
            </div>
          </Section>

          <Section id="webhook" index={n("webhook")} title="Webhook">
            <P>
              ระบบส่ง <I>POST</I> ไปยัง <I>callbackUrl</I> ของรายการ (เฉพาะ deposit.paid) และไปยังทุก endpoint ที่ตั้งไว้ที่หน้า{" "}
              <I>Webhook</I> ของหลังบ้าน ตามเหตุการณ์ที่เลือก (แต่ละ endpoint มี secret ของตัวเอง กดส่งทดสอบและดูประวัติการส่ง
              ส่งซ้ำได้ที่หน้าเดียวกัน) ปกติถึงภายในไม่กี่วินาที ส่วนรายการหมดอายุไม่มี webhook ให้ใช้ GET ดูสถานะ
            </P>
            <CodeBlock label="Body" code={HOOK_BODY} />
            <FieldTable fields={HOOK_FIELDS} />

            <div className="space-y-3">
              <H3>Headers</H3>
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

            <div className="space-y-3">
              <H3>ที่ฝั่งคุณต้องทำ</H3>
              <Callout tone="ok">
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>ตรวจลายเซ็นก่อนเสมอ ไม่ตรงให้ตอบ 401 และไม่ทำอะไรกับออเดอร์</li>
                  <li>ตอบ HTTP 2xx เมื่อรับสำเร็จ ระบบรอคำตอบไม่เกิน 10 วินาที</li>
                  <li>ระบบไม่ตาม redirect (3xx ถือว่าไม่สำเร็จ) ให้ callbackUrl ชี้ตรงถึงปลายทาง</li>
                  <li>อาจได้รับซ้ำ ให้ใช้ depositId หรือ externalRef กันการประมวลผลซ้ำ</li>
                </ul>
              </Callout>
            </div>

            <div className="space-y-3">
              <H3>การลองใหม่</H3>
              <P>
                ถ้าตอบไม่ใช่ 2xx, หมดเวลา หรือเชื่อมต่อไม่ได้ ระบบลองใหม่สูงสุดรวม 8 ครั้ง ห่างกัน 30 วินาที, 1, 2, 4, 8, 16 และ 32
                นาทีตามลำดับ หลังครบ 8 ครั้งจะหยุดส่ง คุณยังเรียก GET ดูสถานะรายการได้ตลอด
              </P>
            </div>

            <div className="space-y-3">
              <H3>ตัวอย่างตรวจลายเซ็น</H3>
              <CodeTabs
                tabs={[
                  { label: "Node.js", code: VERIFY_NODE },
                  { label: "PHP", code: VERIFY_PHP },
                  { label: "Python", code: VERIFY_PY },
                ]}
              />
            </div>
          </Section>

          <Section id="sandbox" index={n("sandbox")} title="โหมดทดสอบ (Sandbox)">
            <P>
              ทดสอบการเชื่อมต่อได้โดยไม่ใช้เงินจริง: เปิดที่เมนู <I>Sandbox</I> ในหลังบ้านเพื่อรับ <I>test API key</I> (ขึ้นต้นด้วย{" "}
              <I>pgk_test_</I>) ใช้ได้กับ endpoint ทุกตัวข้างต้นเหมือนของจริงทุกอย่าง แต่ข้อมูลแยกขาดจากร้านจริง
              ไม่นับในรายงานและไม่มีทางไปแตะข้อมูลจริง ส่วนการ “โอนเงิน” ให้เรียก endpoint จำลองด้านล่าง
            </P>
            <Callout tone="info" title="ควรรู้">
              <ul className="list-disc space-y-1.5 pl-5">
                <li>ตั้ง webhook สำหรับทดสอบแยกในหน้า Sandbox ส่งเหตุการณ์ตัวอย่างและกดส่งซ้ำได้</li>
                <li>
                  ทุก webhook มีฟิลด์ <I>livemode</I> เป็น false เมื่อมาจากโหมดทดสอบ (ของจริงเป็น true)
                </li>
                <li>ล้างข้อมูลทดสอบทั้งหมดได้ทุกเมื่อ test key ยังใช้ต่อได้</li>
                <li>
                  มีตัวอย่าง SDK (Node.js, PHP, Python) ในโฟลเดอร์ <I>sdk/</I> ของ project
                </li>
              </ul>
            </Callout>
            <div className="space-y-6">
              {SANDBOX_ENDPOINTS.map((doc) => (
                <EndpointCard key={doc.id} doc={doc} base={base} placeholder={BASE} />
              ))}
            </div>
          </Section>

          <Section id="example" index={n("example")} title="ตัวอย่างครบวงจร">
            <P>ลำดับที่แนะนำ: สร้างรายการ แสดงยอดให้ลูกค้า รอ webhook เป็นหลัก และใช้การถามสถานะเป็นตัวเสริมในหน้าชำระเงิน</P>
            <CodeBlock label="สร้างรายการฝาก (Node.js)" code={withBase(EXAMPLE_CHECKOUT, base)} />
            <CodeBlock label="ถามสถานะ (ไม่บังคับ)" code={withBase(EXAMPLE_POLL, base)} />
          </Section>

          <Section id="banks" index={n("banks")} title="รหัสธนาคาร">
            <P>ใช้เป็นค่า bank ตอนสร้างผู้ใช้</P>
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {BANKS.map((b) => (
                <li
                  key={b.code}
                  className="flex items-center justify-between gap-3 rounded-xl px-4 py-2.5 ring-1 ring-black/10"
                >
                  <span className="font-mono text-[13px] font-semibold">{b.code}</span>
                  <span className="truncate text-sm text-black/55">{b.name}</span>
                </li>
              ))}
            </ul>
          </Section>

          <Section id="errors" index={n("errors")} title="รหัสข้อผิดพลาด">
            <P>
              เมื่อผิดพลาด response เป็น <I>{`{ "error": "รหัส" }`}</I> พร้อม HTTP status ที่เหมาะสม ให้ตัดสินใจจาก status และค่า
              error ไม่ใช่ข้อความ
            </P>
            <ErrorList rows={ERRORS} />
          </Section>

          <Section id="checklist" index={n("checklist")} title="ก่อนขึ้นใช้งานจริง">
            <ul className="space-y-2.5">
              {CHECKLIST.map((item) => (
                <li
                  key={item}
                  className="flex gap-3 rounded-2xl p-4 text-[15px] leading-7 text-black/70 ring-1 ring-black/10"
                >
                  <span
                    aria-hidden
                    className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-emerald-50 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-600/20 ring-inset"
                  >
                    ✓
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </Section>

          <Section id="faq" index={n("faq")} title="คำถามที่พบบ่อย">
            <Accordion items={FAQ} />
          </Section>
        </div>
      </div>
    </>
  );
}
