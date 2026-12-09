import { PlatformLoginForm } from "@/features/auth/components/platform-login-form";
import { ThemeToggle } from "@/shared/ui/theme-toggle";
import { BrandMark } from "@/shared/ui/brand";

export default function PlatformLoginPage() {
  return (
    <main className="relative flex flex-1 items-center justify-center overflow-hidden px-4">
      <div className="absolute top-4 right-4 z-10">
        <ThemeToggle />
      </div>
      <div aria-hidden className="backdrop-grid pointer-events-none absolute inset-0" />
      <div className="rise relative w-full max-w-sm rounded-3xl bg-white p-8 shadow-lift ring-1 ring-black/[0.06]">
        <div className="mb-7 flex flex-col items-center text-center">
          <BrandMark size={48} />
          <h1 className="mt-4 text-xl font-semibold tracking-tight">ผู้ดูแลระบบ</h1>
          <p className="mt-1 text-sm text-black/50">จัดการร้านค้าทั้งหมด</p>
        </div>
        <PlatformLoginForm />
      </div>
    </main>
  );
}
