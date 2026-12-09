"use client";

import { btnGhost } from "@/shared/ui/styles";

export function PrintButton({ label = "พิมพ์ / บันทึกเป็น PDF" }: { label?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className={`${btnGhost} h-9 px-3 text-xs`}>
      {label}
    </button>
  );
}
