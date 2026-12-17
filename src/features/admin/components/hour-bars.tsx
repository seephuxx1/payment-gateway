import { formatBaht } from "@/shared/utils/money";
import type { VolumePoint } from "../models/overview.model";

/** The last 24 hours as small bars: when money came in, with the busiest hour and the current hour marked. */
export function HourBars({ points }: { points: VolumePoint[] }) {
  const max = Math.max(...points.map((p) => p.totalSatang), 0);
  const peak = max > 0 ? points.findIndex((p) => p.totalSatang === max) : -1;
  const last = points.length - 1;

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3 text-xs text-black/45">
        <span>เงินเข้า 24 ชั่วโมงล่าสุด</span>
        {peak >= 0 && (
          <span>
            ช่วงที่เข้ามากสุด <span className="font-medium text-ink">{points[peak].label}</span> · ฿
            {formatBaht(points[peak].totalSatang)}
          </span>
        )}
      </div>
      <div className="flex h-20 items-end gap-[3px]" role="img" aria-label="ยอดเงินเข้ารายชั่วโมง 24 ชั่วโมงล่าสุด">
        {points.map((point, index) => {
          const height = max > 0 ? Math.max(4, (point.totalSatang / max) * 100) : 4;
          const tone =
            index === peak
              ? "bg-emerald-500"
              : index === last
                ? "bg-ink"
                : point.totalSatang > 0
                  ? "bg-black/25"
                  : "bg-black/[0.08]";
          return (
            <div
              key={point.startMs}
              title={`${point.label} · ฿${formatBaht(point.totalSatang)} · ${point.count} รายการ`}
              className="flex h-full flex-1 items-end"
            >
              <div
                className={`bar-grow w-full rounded-[3px] ${tone}`}
                style={{ height: `${height}%`, ["--i" as string]: index }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] text-black/35">
        <span>{points[0]?.label}</span>
        <span>{points[Math.floor(points.length / 2)]?.label}</span>
        <span>ตอนนี้</span>
      </div>
    </div>
  );
}
