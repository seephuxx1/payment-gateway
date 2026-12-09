"use client";

import { useState } from "react";
import { btnGhost } from "@/shared/ui/styles";
import { renderSlipImage } from "../lib/render-slip-image";
import type { SlipAccent, SlipData } from "../models/slip.model";

function fileNameFor(data: SlipData): string {
  const safe = (data.reference || "slip").replace(/[^\w-]+/g, "-");
  return `slip-${safe}.png`;
}

/** Saves the slip as a PNG image, the way a bank slip is saved: share sheet on phones, a download elsewhere. */
export function SaveSlipButton({
  data,
  accent = "green",
  sample = false,
  label = "บันทึกรูปสลิป",
  className = "",
  primary = false,
}: {
  data: SlipData;
  accent?: SlipAccent;
  sample?: boolean;
  label?: string;
  className?: string;
  primary?: boolean;
}) {
  const [state, setState] = useState<"idle" | "working" | "saved" | "error">("idle");

  async function save() {
    setState("working");
    try {
      const blob = await renderSlipImage(data, accent, sample);
      const name = fileNameFor(data);
      const file = new File([blob], name, { type: "image/png" });
      const isPhone = /android|iphone|ipad|ipod/i.test(navigator.userAgent);
      if (isPhone && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "สลิปการชำระเงิน" }).catch((error: unknown) => {
          // Closing the share sheet is not an error.
          if (!(error instanceof DOMException && error.name === "AbortError")) throw error;
        });
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = name;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      }
      setState("saved");
      setTimeout(() => setState("idle"), 2000);
    } catch {
      setState("error");
      setTimeout(() => setState("idle"), 3000);
    }
  }

  const style = primary
    ? "h-9 rounded-xl bg-ink px-4 text-xs font-medium text-white hover:opacity-90"
    : `${btnGhost} h-9 px-3 text-xs`;
  return (
    <button
      type="button"
      onClick={save}
      disabled={state === "working"}
      className={`inline-flex items-center justify-center gap-1.5 transition disabled:opacity-60 ${style} ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        className="h-4 w-4 fill-none stroke-current"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" />
      </svg>
      {state === "working"
        ? "กำลังสร้างรูป…"
        : state === "saved"
          ? "บันทึกแล้ว ✓"
          : state === "error"
            ? "บันทึกไม่สำเร็จ ลองอีกครั้ง"
            : label}
    </button>
  );
}
