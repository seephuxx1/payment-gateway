"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { btnPrimary, errorCls } from "@/shared/ui/styles";
import { enableSandboxAction } from "../actions/sandbox.actions";

export function EnableSandbox() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-3">
      {error && <p className={errorCls}>{error}</p>}
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await enableSandboxAction();
            if (!result.ok) setError(result.error);
            else router.refresh();
          })
        }
        className={`${btnPrimary} sm:w-auto`}
      >
        {pending ? "กำลังเปิด…" : "เปิดใช้งานโหมดทดสอบ"}
      </button>
    </div>
  );
}
