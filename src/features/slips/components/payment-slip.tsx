import { bankName } from "@/features/banks";
import { bahtText } from "@/shared/utils/baht-text";
import { formatBaht, formatDateTime } from "@/shared/utils/money";
import { SLIP_ACCENTS, type SlipAccent, type SlipData } from "../models/slip.model";

const PAPER = "#ffffff";
const INK = "#0f1117";
const MUTED = "#6b7280";
const LINE = "#e5e7eb";

function maskedAccount(accountNo: string): string {
  const digits = accountNo.replace(/\D/g, "");
  return digits.length >= 4 ? `xxx-x-x${digits.slice(-4)}-x` : digits || "—";
}

function initials(name: string): string {
  const trimmed = name.replace(/^(นางสาว|นาย|นาง|น\.ส\.|mr\.?|mrs\.?|miss|ms\.?)\s*/i, "").trim();
  // Thai leading vowels (เ แ โ ใ ไ) are written before the consonant they belong to, so skip them.
  const first = [...trimmed].find((char) => !/[เแโใไ]/.test(char));
  return (first ?? "?").toUpperCase();
}

function Party({
  label,
  name,
  bank,
  accountNo,
  accent,
}: {
  label: string;
  name: string;
  bank: string;
  accountNo: string;
  accent: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
        style={{ background: `${accent}1a`, color: accent }}
      >
        {initials(name)}
      </span>
      <div className="min-w-0">
        <div className="text-[11px]" style={{ color: MUTED }}>
          {label}
        </div>
        <div className="truncate text-[15px] font-semibold">{name || "—"}</div>
        <div className="truncate text-xs" style={{ color: MUTED }}>
          {bankName(bank)} · {maskedAccount(accountNo)}
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-[13px]">
      <span className="shrink-0" style={{ color: MUTED }}>
        {label}
      </span>
      <span className={`text-right break-words ${mono ? "font-mono text-xs" : "font-medium"}`}>{value}</span>
    </div>
  );
}

/**
 * Our own payment slip. It is deliberately not styled like any bank's slip: it states that it is issued by the shop
 * through this system. Slips made from typed-in data (`sample`) carry a watermark and a disclaimer.
 */
export function PaymentSlip({
  data,
  accent = "green",
  sample = false,
  id,
}: {
  data: SlipData;
  accent?: SlipAccent;
  sample?: boolean;
  id?: string;
}) {
  const color = SLIP_ACCENTS.find((item) => item.key === accent)?.color ?? SLIP_ACCENTS[0].color;
  const words = bahtText(data.amountSatang);

  return (
    <article
      id={id}
      aria-label="สลิปการชำระเงิน"
      className="relative mx-auto w-full max-w-[380px] overflow-hidden rounded-[28px] font-sans"
      style={{
        background: PAPER,
        color: INK,
        boxShadow: "0 1px 2px rgba(15,17,23,0.06), 0 24px 48px -24px rgba(15,17,23,0.35)",
      }}
    >
      <div className="h-2" style={{ background: color }} />

      <header className="flex items-center justify-between gap-3 px-6 pt-5">
        <div className="flex min-w-0 items-center gap-2.5">
          {/* Fixed colours: the slip is always printed on white, whichever theme the page uses. */}
          <svg aria-hidden width={28} height={28} viewBox="0 0 32 32" className="shrink-0">
            <rect width="32" height="32" rx="9" fill={INK} />
            <g fill="none" stroke={PAPER} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="16" cy="16" r="8.5" />
              <path d="M12.4 16.3l2.6 2.6 4.8-5.4" />
            </g>
          </svg>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">{data.shopName || "ร้านค้า"}</div>
            <div className="text-[11px]" style={{ color: MUTED }}>
              ใบสลิปการชำระเงิน
            </div>
          </div>
        </div>
        <span
          className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold"
          style={{ background: `${color}1a`, color }}
        >
          ชำระสำเร็จ
        </span>
      </header>

      <section className="px-6 pt-6 pb-5 text-center">
        <span
          className="mx-auto flex h-12 w-12 items-center justify-center rounded-full"
          style={{ background: color }}
          aria-hidden
        >
          <svg
            viewBox="0 0 24 24"
            className="h-6 w-6 fill-none stroke-white"
            strokeWidth={2.6}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        </span>
        <div className="mt-4 text-xs" style={{ color: MUTED }}>
          จำนวนเงิน
        </div>
        <div className="num mt-1 text-[38px] leading-none font-semibold tracking-tight">
          ฿{formatBaht(data.amountSatang)}
        </div>
        {words && (
          <div className="mt-2 text-xs" style={{ color: MUTED }}>
            ({words})
          </div>
        )}
        <div className="mt-3 text-[13px] font-medium">{formatDateTime(data.paidAt)}</div>
      </section>

      <div className="mx-6 border-t border-dashed" style={{ borderColor: LINE }} />

      <section className="space-y-3 px-6 py-5">
        <Party label="จาก" name={data.from.name} bank={data.from.bank} accountNo={data.from.accountNo} accent={color} />
        <div className="ml-5 h-4 border-l-2 border-dotted" style={{ borderColor: LINE }} aria-hidden />
        <Party label="ถึง" name={data.to.name} bank={data.to.bank} accountNo={data.to.accountNo} accent={color} />
      </section>

      <div className="mx-6 border-t border-dashed" style={{ borderColor: LINE }} />

      <section className="px-6 py-3">
        <Row label="เลขที่รายการ" value={data.reference || "—"} mono />
        {data.feeSatang > 0 && <Row label="ค่าธรรมเนียม" value={`฿${formatBaht(data.feeSatang)}`} />}
        {data.memo && <Row label="บันทึกช่วยจำ" value={data.memo} />}
      </section>

      <footer className="px-6 pt-2 pb-6 text-center">
        <div className="rounded-2xl px-4 py-3" style={{ background: "#f6f7fb" }}>
          <div className="text-[10px] tracking-wide" style={{ color: MUTED }}>
            รหัสตรวจสอบ
          </div>
          <div className="mt-0.5 font-mono text-sm font-semibold tracking-[0.18em]">{data.verifyCode}</div>
        </div>
        <p className="mt-3 text-[10.5px] leading-relaxed" style={{ color: MUTED }}>
          {sample
            ? "สลิปตัวอย่างสำหรับดูรูปแบบ ไม่ใช่หลักฐานการชำระเงินจริง"
            : `ออกโดย ${data.shopName || "ร้านค้า"} ผ่านระบบ Payment Gateway`}
        </p>
      </footer>

      {sample && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
        >
          <span
            className="-rotate-[24deg] text-[64px] font-bold tracking-widest whitespace-nowrap select-none"
            style={{ color: INK, opacity: 0.06 }}
          >
            ตัวอย่าง
          </span>
        </div>
      )}
    </article>
  );
}
