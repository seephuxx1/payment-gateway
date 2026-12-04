import Link from "next/link";
import { ROUTES } from "@/config/constants";
import { CustomerLoginForm } from "@/features/auth/components/customer-login-form";
import { CustomerShell } from "@/shared/ui/customer-shell";

export default function CustomerLoginPage() {
  return (
    <CustomerShell>
      <div className="rise w-full max-w-md">
        <div className="mb-8 text-center">
          <h1 className="text-[28px] font-semibold tracking-tight">ยินดีต้อนรับกลับมา</h1>
          <p className="mt-2 text-sm text-black/50">เข้าสู่ระบบเพื่อดูเครดิตและฝากเงินเข้าบัญชีของคุณ</p>
        </div>
        <div className="rounded-3xl bg-white p-7 shadow-lift ring-1 ring-black/[0.06]">
          <CustomerLoginForm />
        </div>
        <p className="mt-6 text-center text-sm text-black/50">
          ยังไม่มีบัญชี?{" "}
          <Link
            href={ROUTES.register}
            className="font-medium text-ink underline decoration-black/20 underline-offset-4 hover:decoration-ink"
          >
            สมัครใช้งาน
          </Link>
        </p>
      </div>
    </CustomerShell>
  );
}
