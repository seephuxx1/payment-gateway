import { AdminLoginForm } from "@/features/auth/components/admin-login-form";
import { BrandMark } from "@/shared/ui/brand";

export default function LoginPage() {
  return (
    <main className="relative flex flex-1 items-center justify-center overflow-hidden px-4">
      <div aria-hidden className="backdrop-grid pointer-events-none absolute inset-0" />
      <div className="rise relative w-full max-w-sm rounded-3xl bg-white p-8 shadow-lift ring-1 ring-black/[0.06]">
        <div className="mb-7 flex flex-col items-center text-center">
          <BrandMark size={48} />
          <h1 className="mt-4 text-xl font-semibold tracking-tight">เข้าสู่ระบบหลังบ้าน</h1>
          <p className="mt-1 text-sm text-black/50">Payment Gateway</p>
        </div>
        <AdminLoginForm />
      </div>
    </main>
  );
}
