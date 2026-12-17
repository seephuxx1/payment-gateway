import Link from "next/link";
import { Icon } from "@/shared/ui/icons";

export interface TaskTile {
  key: string;
  label: string;
  hint: string;
  value: number;
  href: string;
}

/** What needs a person right now. A tile with nothing waiting says so instead of showing a lonely zero. */
export function TaskTiles({ tiles }: { tiles: TaskTile[] }) {
  if (tiles.length === 0) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {tiles.map((tile, index) => {
        const waiting = tile.value > 0;
        return (
          <Link
            key={tile.key}
            href={tile.href}
            style={{ animationDelay: `${120 + index * 50}ms` }}
            className={`rise lift group flex items-center gap-4 rounded-2xl p-4 ring-1 transition ${
              waiting
                ? "bg-amber-50 ring-amber-600/25 hover:ring-amber-500/50"
                : "bg-white ring-black/10 hover:ring-black/20"
            }`}
          >
            <span
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                waiting ? "bg-amber-500/15 text-amber-700" : "bg-emerald-500/10 text-emerald-600"
              }`}
            >
              {waiting ? (
                <span className="num text-lg font-bold">{tile.value > 99 ? "99+" : tile.value}</span>
              ) : (
                <Icon name="check" className="h-5 w-5" strokeWidth={2.5} />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className={`block truncate text-sm font-semibold ${waiting ? "text-amber-800" : ""}`}>
                {tile.label}
              </span>
              <span className={`block truncate text-xs ${waiting ? "text-amber-700/80" : "text-black/45"}`}>
                {waiting ? tile.hint : "ไม่มีรายการค้าง"}
              </span>
            </span>
            <Icon
              name="chevronRight"
              className={`h-4 w-4 shrink-0 transition group-hover:translate-x-0.5 ${waiting ? "text-amber-700" : "text-black/30"}`}
            />
          </Link>
        );
      })}
    </div>
  );
}
