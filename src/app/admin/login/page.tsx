import Link from "next/link";
import { MERCHANT_SIGNUP_OPEN, ROUTES } from "@/config/constants";
import { MerchantLoginForm } from "@/features/auth/components/merchant-login-form";
import { ThemeToggle } from "@/shared/ui/theme-toggle";
import { BrandMark } from "@/shared/ui/brand";

export default function LoginPage() {
  return (
    <main className="relative flex flex-1 items-center justify-center overflow-hidden px-4 py-10">
      <div className="absolute top-4 right-4 z-10">
        <ThemeToggle />
      </div>
      <div aria-hidden className="backdrop-grid pointer-events-none absolute inset-0" />
      <div className="rise relative w-full max-w-sm">
        <div className="rounded-3xl bg-white p-8 shadow-lift ring-1 ring-black/[0.06]">
          <div className="mb-7 flex flex-col items-center text-center">
            <BrandMark size={48} />
            <h1 className="mt-4 text-xl font-semibold tracking-tight">Payment Gateway</h1>
          </div>
          <MerchantLoginForm />
        </div>
        {MERCHANT_SIGNUP_OPEN && (
          <p className="mt-6 text-center text-sm text-black/50">
            ยังไม่มีร้านค้า?{" "}
            <Link
              href={ROUTES.adminRegister}
              className="font-medium text-ink underline decoration-black/20 underline-offset-4 hover:decoration-ink"
            >
              สมัครร้านค้า
            </Link>
          </p>
        )}
      </div>
    </main>
  );
}
