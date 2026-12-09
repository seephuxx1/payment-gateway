import { merchantLogout } from "@/features/auth/actions/merchant-auth.actions";
import { ThemeToggle } from "@/shared/ui/theme-toggle";
import { BrandMark } from "@/shared/ui/brand";

const STEPS = [
  { label: "ส่งข้อมูลร้านค้าแล้ว", done: true },
  { label: "รอทีมงานตรวจสอบและอนุมัติ", done: false },
  { label: "เปิดใช้งานร้านค้า ตั้งบัญชีรับเงินและรับ API key", done: false },
];

export function PendingApproval({ shopName }: { shopName: string }) {
  return (
    <main className="relative flex min-h-screen flex-1 items-center justify-center overflow-hidden px-4">
      <div className="absolute top-4 right-4 z-10">
        <ThemeToggle />
      </div>
      <div aria-hidden className="backdrop-grid pointer-events-none absolute inset-0" />
      <div className="rise relative w-full max-w-md rounded-3xl bg-white p-8 shadow-lift ring-1 ring-black/[0.06]">
        <div className="flex flex-col items-center text-center">
          <BrandMark size={48} />
          <h1 className="mt-4 text-xl font-semibold tracking-tight">ได้รับคำขอเปิดร้านแล้ว</h1>
          <p className="mt-1.5 text-sm text-black/50">
            ร้าน <span className="font-medium text-ink">{shopName}</span> อยู่ระหว่างรอการอนุมัติ
          </p>
        </div>
        <ol className="mt-7 space-y-3">
          {STEPS.map((step) => (
            <li key={step.label} className="flex items-center gap-3 text-sm">
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] ring-1 ring-inset ${
                  step.done ? "bg-ink text-white ring-ink" : "text-black/30 ring-black/20"
                }`}
              >
                {step.done ? "✓" : "○"}
              </span>
              <span className={step.done ? "text-black/45" : ""}>{step.label}</span>
            </li>
          ))}
        </ol>
        <p className="mt-6 text-center text-xs text-black/40">เมื่ออนุมัติแล้วรีเฟรชหน้านี้ได้เลย</p>
        <form action={merchantLogout} className="mt-5 text-center">
          <button type="submit" className="text-xs text-black/45 underline underline-offset-4 hover:text-ink">
            ออกจากระบบ
          </button>
        </form>
      </div>
    </main>
  );
}
