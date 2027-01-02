import { Card } from "@/components/ui/card";

/**
 * Loading placeholders for the streamed dashboard. They render while a Suspense
 * boundary waits on Cinc data. `motion-safe:animate-pulse` respects
 * `prefers-reduced-motion`; the bars are `aria-hidden` and each waiting region
 * carries an SR-only `role="status"` so screen readers are told work is in
 * flight (see DashboardSkeleton / the leading preview).
 */

/** Stat-tile grid shared by the dashboard, its fast preview, and this skeleton. */
export const TILE_GRID = "grid grid-cols-2 gap-3 lg:grid-cols-4";

/** The same with a fifth tile, when nodes split into failing and offline. */
export const TILE_GRID_5 = "grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5";

/**
 * A stat tile's box, minus its border color: tighter on phones, where tiles sit
 * two to a row. A column, since a button would center its content vertically.
 */
export const TILE_BOX =
  "flex flex-col items-start rounded-lg border bg-surface p-3 text-left shadow-[var(--shadow-sm)] sm:p-4";

/** What's in a stat tile: a label, a big number and a line about it. */
export function TileBody({
  label,
  icon,
  tone,
  value,
  help,
}: {
  label: string;
  icon?: React.ReactNode;
  /** Text color class of the number. */
  tone: string;
  value: React.ReactNode;
  help: React.ReactNode;
}) {
  return (
    <>
      <span className="flex w-full items-center justify-between gap-2 text-sm text-muted-strong">{label}{icon}</span>
      <span className={`text-2xl font-semibold tabular-nums sm:text-[2rem] sm:leading-[2.375rem] ${tone}`}>
        {value}
      </span>
      <span className="mt-1 text-[13px] leading-[1.125rem] text-muted-strong">{help}</span>
    </>
  );
}

/** Soft pulsing bar used to stand in for a not-yet-loaded value. */
function Bar({
  className,
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      aria-hidden="true"
      style={style}
      className={`rounded bg-surface-2 motion-safe:animate-pulse ${className ?? ""}`}
    />
  );
}

/**
 * A stat-tile placeholder. A `label` keeps the tile's heading stable while only
 * its number is loading (used for the Outdated tile during the fast-count
 * phase); omit it to skeleton the whole tile.
 */
export function TileSkeleton({ label }: { label?: string }) {
  return (
    <div className={`${TILE_BOX} border-border`}>
      {label ? (
        <span className="text-sm text-muted-strong">{label}</span>
      ) : (
        <Bar className="h-5 w-24" />
      )}
      <Bar className="mt-1 h-8 w-12" />
      <Bar className="mt-2 h-3.5 w-28 max-w-full" />
    </div>
  );
}

/** Row of four tile placeholders matching the dashboard's tile grid. */
export function TilesSkeleton() {
  return (
    <div className={TILE_GRID}>
      <TileSkeleton />
      <TileSkeleton />
      <TileSkeleton />
      <TileSkeleton />
    </div>
  );
}

/** The last-check-in histogram card as a skeleton, same height as the real one. */
export function HistogramSkeleton() {
  return (
    <Card flush className="p-4">
      <span className="text-base font-semibold text-text">Last check-in</span>
      <div aria-hidden="true" className="mt-5 flex h-[7.75rem] items-end gap-1.5">
        {[70, 45, 20, 12, 15, 10, 8].map((h, i) => (
          <Bar key={i} className="flex-1" style={{ height: `${h}%` }} />
        ))}
      </div>
    </Card>
  );
}

/** The node-list card as a skeleton: a header bar plus a few empty rows. */
export function ListSkeleton() {
  return (
    <Card flush>
      <div className="border-b border-border px-4 py-3">
        <Bar className="h-4 w-20" />
      </div>
      <div aria-hidden="true">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="flex items-center gap-4 border-b border-border px-4 py-3 last:border-0"
          >
            <Bar className="h-4 w-40" />
            <Bar className="h-4 w-20" />
            <Bar className="h-4 w-24" />
          </div>
        ))}
      </div>
    </Card>
  );
}

/** Full-dashboard skeleton: the instant first paint before any data lands. */
export function DashboardSkeleton() {
  return (
    <div className="space-y-4">
      <p role="status" className="sr-only">
        Loading fleet…
      </p>
      <TilesSkeleton />
      <HistogramSkeleton />
      <ListSkeleton />
    </div>
  );
}
