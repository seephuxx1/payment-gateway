import type { RiskCheck, RiskLevel, RiskStatus } from "../models/withdrawal-risk.model";

const LEVEL: Record<RiskLevel, { label: string; chip: string; bar: string }> = {
  low: { label: "ความเสี่ยงต่ำ", chip: "bg-emerald-500/12 text-emerald-300 ring-emerald-400/25", bar: "bg-emerald-400" },
  medium: { label: "ควรตรวจ", chip: "bg-amber-500/12 text-amber-300 ring-amber-400/25", bar: "bg-amber-400" },
  high: { label: "ความเสี่ยงสูง", chip: "bg-rose-500/12 text-rose-300 ring-rose-400/25", bar: "bg-rose-400" },
};

export function RiskBadge({ level }: { level: RiskLevel }) {
  const style = LEVEL[level];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset ${style.chip}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.bar}`} />
      {style.label}
    </span>
  );
}

/** A 0–100 gauge so a glance tells how worried to be. */
export function RiskMeter({ level, score }: { level: RiskLevel; score: number }) {
  const width = Math.min(100, Math.max(6, score));
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <RiskBadge level={level} />
        <span className="num text-black/40">คะแนน {score}/100</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-black/[0.07]">
        <div className={`h-full rounded-full ${LEVEL[level].bar}`} style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}

const MARK: Record<RiskStatus, { icon: string; cls: string }> = {
  pass: { icon: "✓", cls: "bg-emerald-500/15 text-emerald-300" },
  info: { icon: "i", cls: "bg-sky-500/15 text-sky-300" },
  warn: { icon: "!", cls: "bg-amber-500/15 text-amber-300" },
  fail: { icon: "✕", cls: "bg-rose-500/15 text-rose-300" },
};

export function RiskChecks({ checks }: { checks: RiskCheck[] }) {
  return (
    <ul className="divide-y divide-black/[0.05]">
      {checks.map((check, index) => (
        <li key={check.key} className="rise flex gap-3 px-5 py-3" style={{ animationDelay: `${index * 45}ms` }}>
          <span
            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${MARK[check.status].cls}`}
            aria-label={check.status}
          >
            {MARK[check.status].icon}
          </span>
          <div className="min-w-0">
            <div className="text-sm font-medium">{check.label}</div>
            <div className="mt-0.5 text-xs leading-relaxed text-black/50">{check.detail}</div>
          </div>
        </li>
      ))}
    </ul>
  );
}
