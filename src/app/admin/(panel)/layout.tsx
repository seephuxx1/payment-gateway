import type { ReactNode } from "react";
import { PanelShell } from "@/features/admin/components/panel-shell";

export default function PanelLayout({ children }: { children: ReactNode }) {
  return <PanelShell>{children}</PanelShell>;
}
