import Link from "next/link";
import { ROUTES } from "@/config/constants";
import { formatBaht } from "@/shared/utils/money";
import { ChartHover, type ChartTip } from "./chart-hover";
import type { Overview, VolumeRange } from "../models/overview.model";

const RANGES: { value: VolumeRange; label: string }[] = [
  { value: "24h", label: "24 ชม." },
  { value: "7d", label: "7 วัน" },
  { value: "30d", label: "30 วัน" },
];

const WIDTH = 720;
const HEIGHT = 224;
const PAD = { top: 12, right: 8, bottom: 28, left: 44 };

function formatCompact(satang: number): string {
  const baht = satang / 100;
  if (baht >= 1_000_000) return `${(baht / 1_000_000).toFixed(1)}M`;
  if (baht >= 10_000) return `${Math.round(baht / 1000)}k`;
  if (baht >= 1000) return `${(baht / 1000).toFixed(1)}k`;
  return String(Math.round(baht));
}

function niceCeil(value: number): number {
  if (value <= 0) return 100;
  const exponent = Math.pow(10, Math.floor(Math.log10(value)));
  for (const step of [1, 2, 2.5, 5, 10]) {
    if (value <= step * exponent) return step * exponent;
  }
  return 10 * exponent;
}

/** Monotone cubic path through the points, so the line never dips below a lower neighbour. */
function smoothPath(pts: { x: number; y: number }[]): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M${pts[0].x} ${pts[0].y}`;
  const n = pts.length;
  const dx = pts.slice(1).map((p, i) => p.x - pts[i].x);
  const slope = pts.slice(1).map((p, i) => (p.y - pts[i].y) / dx[i]);
  const tan = [slope[0]];
  for (let i = 1; i < n - 1; i++) tan.push(slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2);
  tan.push(slope[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) {
      tan[i] = 0;
      tan[i + 1] = 0;
      continue;
    }
    const a = tan[i] / slope[i];
    const b = tan[i + 1] / slope[i];
    const h = Math.hypot(a, b);
    if (h > 3) {
      tan[i] = (3 * a * slope[i]) / h;
      tan[i + 1] = (3 * b * slope[i]) / h;
    }
  }
  let d = `M${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < n - 1; i++) {
    const c = dx[i] / 3;
    d += ` C${pts[i].x + c} ${pts[i].y + tan[i] * c} ${pts[i + 1].x - c} ${pts[i + 1].y - tan[i + 1] * c} ${pts[i + 1].x} ${pts[i + 1].y}`;
  }
  return d;
}

export function VolumeChart({ volume }: { volume: Overview["volume"] }) {
  const { points } = volume;
  const maxSatang = Math.max(...points.map((point) => point.totalSatang), 0);
  const top = niceCeil(maxSatang / 100) * 100;
  const innerW = WIDTH - PAD.left - PAD.right;
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const slot = innerW / points.length;
  const labelEvery = points.length > 12 ? Math.ceil(points.length / 6) : 1;
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const pts = points.map((point, index) => ({
    x: PAD.left + slot * index + slot / 2,
    y: PAD.top + innerH - (top > 0 ? (point.totalSatang / top) * innerH : 0),
  }));
  const line = smoothPath(pts);
  const baseY = PAD.top + innerH;
  const area = pts.length > 1 ? `${line} L${pts[pts.length - 1].x} ${baseY} L${pts[0].x} ${baseY} Z` : "";
  const tips: ChartTip[] = points.map((point, index) => ({
    x: (pts[index].x / WIDTH) * 100,
    y: (pts[index].y / HEIGHT) * 100,
    label: point.label,
    amount: `฿${formatBaht(point.totalSatang)}`,
    count: point.count,
  }));
  const peak = maxSatang > 0 ? points.findIndex((point) => point.totalSatang === maxSatang) : -1;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
        <div>
          <div className="text-[13px] text-black/50">ยอดรับตามช่วงเวลา</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="num text-[26px] font-semibold">฿{formatBaht(volume.totalSatang)}</span>
            <span className="text-xs text-black/40">{volume.count} รายการ</span>
          </div>
        </div>
        <div className="flex rounded-full bg-black/[0.05] p-0.5 text-xs font-medium">
          {RANGES.map((range) => (
            <Link
              key={range.value}
              href={`${ROUTES.admin}?range=${range.value}`}
              scroll={false}
              aria-current={volume.range === range.value ? "true" : undefined}
              className={`rounded-full px-3 py-1.5 transition ${
                volume.range === range.value ? "bg-white text-ink shadow-sm" : "text-black/50 hover:text-ink"
              }`}
            >
              {range.label}
            </Link>
          ))}
        </div>
      </div>

      <ChartHover tips={tips}>
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="h-auto w-full" role="img" aria-label="กราฟยอดรับ">
          {ticks.map((tick) => {
            const y = PAD.top + innerH - tick * innerH;
            return (
              <g key={tick}>
                <line
                  x1={PAD.left}
                  x2={WIDTH - PAD.right}
                  y1={y}
                  y2={y}
                  className={tick === 0 ? "stroke-black/15" : "stroke-black/[0.06]"}
                  strokeDasharray={tick === 0 ? undefined : "3 4"}
                />
                <text x={PAD.left - 8} y={y + 3.5} textAnchor="end" className="fill-black/35 text-[10px]">
                  {formatCompact(top * tick)}
                </text>
              </g>
            );
          })}

          {area && <path d={area} className="chart-area fill-ink/[0.07]" />}
          {line && maxSatang > 0 && (
            <path
              d={line}
              pathLength={1}
              fill="none"
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="chart-line stroke-ink"
            />
          )}
          {maxSatang === 0 && (
            <line
              x1={PAD.left}
              x2={WIDTH - PAD.right}
              y1={baseY}
              y2={baseY}
              className="stroke-black/25"
              strokeWidth={2}
            />
          )}

          {points.map((point, index) => (
            <g key={point.startMs} className="group">
              <rect x={PAD.left + slot * index} y={PAD.top} width={slot} height={innerH} className="fill-transparent" />
              {point.totalSatang > 0 && (
                <circle
                  cx={pts[index].x}
                  cy={pts[index].y}
                  r={index === peak ? 4.5 : 3}
                  className={`chart-dot ${index === peak ? "fill-ink" : "fill-paper stroke-ink"}`}
                  strokeWidth={index === peak ? 0 : 1.8}
                  style={{ animationDelay: `${0.5 + (index / points.length) * 0.7}s` }}
                />
              )}
              <title>{`${point.label} — ฿${formatBaht(point.totalSatang)} · ${point.count} รายการ`}</title>
              {index % labelEvery === 0 && (
                <text x={pts[index].x} y={HEIGHT - 8} textAnchor="middle" className="fill-black/40 text-[10px]">
                  {point.label}
                </text>
              )}
            </g>
          ))}
        </svg>
      </ChartHover>
    </div>
  );
}
