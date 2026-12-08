import Link from "next/link";
import { ROUTES } from "@/config/constants";
import { Icon } from "@/shared/ui/icons";

export interface SetupStep {
  label: string;
  hint: string;
  href: string;
  done: boolean;
  /** Shown for reference but not needed for money to be detected (e.g. only the API integration uses it). */
  optional?: boolean;
}

export function SetupChecklist({ steps }: { steps: SetupStep[] }) {
  const required = steps.filter((step) => !step.optional);
  const done = required.filter((step) => step.done).length;
  if (done === required.length) return null;

  return (
    <section className="mb-6 overflow-hidden rounded-2xl bg-white shadow-soft ring-1 ring-black/[0.06]">
      <div className="flex items-center justify-between gap-4 border-b border-black/[0.06] px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold">เริ่มต้นใช้งาน</h2>
          <p className="mt-0.5 text-xs text-black/45">ทำให้ครบเพื่อให้ระบบรับเงินและตรวจเงินเข้าอัตโนมัติ</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="h-1.5 w-28 overflow-hidden rounded-full bg-black/[0.07]" aria-hidden>
            <div
              className="h-full rounded-full bg-ink transition-[width]"
              style={{ width: `${(done / required.length) * 100}%` }}
            />
          </div>
          <span className="num text-xs font-medium text-black/55">
            {done}/{required.length}
          </span>
        </div>
      </div>
      <ul className="grid divide-y divide-black/[0.06] md:grid-cols-3 md:divide-x md:divide-y-0">
        {steps.map((step) => (
          <li key={step.label}>
            <Link href={step.href} className="flex h-full items-start gap-3 px-5 py-4 transition hover:bg-black/[0.02]">
              <span
                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ring-1 ring-inset ${
                  step.done ? "bg-ink text-white ring-ink" : "text-transparent ring-black/20"
                }`}
              >
                <Icon name="check" className="h-3 w-3" strokeWidth={3} />
              </span>
              <span className="min-w-0">
                <span className={`block text-sm font-medium ${step.done ? "text-black/40 line-through" : ""}`}>
                  {step.label}
                  {step.optional && <span className="ml-2 text-[11px] font-normal text-black/35">ไม่บังคับ</span>}
                </span>
                <span className="mt-0.5 block text-xs text-black/45">{step.hint}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export const SETUP_LINKS = {
  receiver: ROUTES.adminAccounts,
  line: ROUTES.adminAccounts,
  key: ROUTES.adminApiKeys,
};
