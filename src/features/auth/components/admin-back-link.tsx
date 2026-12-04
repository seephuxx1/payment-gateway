import { Suspense } from "react";
import { isAdmin } from "../services/admin-session.service";

async function BackLink() {
  if (!(await isAdmin())) return null;
  return (
    <a
      href="/admin"
      className="inline-flex h-9 items-center gap-1.5 rounded-full bg-ink px-3.5 text-xs font-medium text-white shadow-soft transition hover:bg-black/80"
    >
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-none stroke-current stroke-2" aria-hidden>
        <path d="M15 6l-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      กลับหลังบ้าน
    </a>
  );
}

export function AdminBackLink() {
  return (
    <Suspense fallback={null}>
      <BackLink />
    </Suspense>
  );
}
