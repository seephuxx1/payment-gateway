import Link from "next/link";
import type { ReactNode } from "react";
import { AdminBackLink } from "./admin-back-link";
import { BrandMark, Wordmark } from "./brand";

/** โครงหน้าฝั่งลูกค้า: แถบบนเรียบๆ + พื้นหลังตารางจาง + เนื้อหากึ่งกลาง */
export function CustomerShell({ children, headerRight }: { children: ReactNode; headerRight?: ReactNode }) {
  return (
    <div className="relative flex min-h-screen flex-1 flex-col overflow-hidden">
      <div aria-hidden className="backdrop-grid pointer-events-none absolute inset-0" />
      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5">
        <Link
          href="/"
          className="flex items-center gap-2.5 rounded-xl outline-none focus-visible:ring-4 focus-visible:ring-black/10"
        >
          <BrandMark size={32} />
          <Wordmark />
        </Link>
        <div className="flex items-center gap-3">
          <AdminBackLink />
          {headerRight}
        </div>
      </header>
      <main className="relative z-10 flex flex-1 items-start justify-center px-4 pt-4 pb-16 sm:pt-10">{children}</main>
    </div>
  );
}
