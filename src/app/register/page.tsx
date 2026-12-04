import Link from "next/link";
import { ROUTES } from "@/config/constants";
import { RegisterForm } from "@/features/auth/components/register-form";
import { CustomerShell } from "@/shared/ui/customer-shell";

export default function RegisterPage() {
  return (
    <CustomerShell>
      <div className="rise w-full max-w-lg">
        <div className="mb-8 text-center">
          <h1 className="text-[28px] font-semibold tracking-tight">สร้างบัญชีใหม่</h1>
          <p className="mt-2 text-sm text-black/50">กรอกข้อมูลและบัญชีธนาคารของคุณ เพื่อเริ่มฝากเงิน</p>
        </div>
        <div className="rounded-3xl bg-white p-7 shadow-lift ring-1 ring-black/[0.06]">
          <RegisterForm />
        </div>
        <p className="mt-6 text-center text-sm text-black/50">
          มีบัญชีอยู่แล้ว?{" "}
          <Link
            href={ROUTES.login}
            className="font-medium text-ink underline decoration-black/20 underline-offset-4 hover:decoration-ink"
          >
            เข้าสู่ระบบ
          </Link>
        </p>
      </div>
    </CustomerShell>
  );
}
