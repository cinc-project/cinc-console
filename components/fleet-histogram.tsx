import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { CHECKIN_BUCKETS } from "@/lib/cinc/fleet";

/** Bar area height in px; bar heights scale to the tallest bucket. */
const CHART_PX = 78;

/**
 * Last-check-in histogram: node counts per CHECKIN_BUCKETS entry. The bucket
 * labels carry the meaning and color only repeats it; each bucket also has an
 * SR-only sentence, so the chart reads as a list.
 */
export function CheckInHistogram({ counts }: { counts: number[] }) {
  const max = Math.max(1, ...counts);
  return (
    <Card flush className="p-4">
      <h2 id="checkin-histogram" className="text-base font-semibold text-text">
        Last check-in
      </h2>
      <ul aria-labelledby="checkin-histogram" className="mt-5 flex items-end gap-1.5 sm:gap-2">
        {CHECKIN_BUCKETS.map((b, i) => {
          const count = counts[i] ?? 0;
          return (
            <li key={b.label} className="flex min-w-0 flex-1 flex-col items-center">
              <span className="sr-only">
                {count} {count === 1 ? "node" : "nodes"}{" "}
                {b.maxMs === null ? "never checked in" : `last checked in ${b.description}`}
              </span>
              {/* The count sits on its bar; the extra height is the count's line. */}
              <span
                aria-hidden="true"
                className="flex w-full flex-col items-center justify-end gap-1"
                style={{ height: CHART_PX + 24 }}
              >
                <span className="text-[13px] leading-5 tabular-nums text-muted-strong">{count}</span>
                <span
                  className={cn("w-full rounded-t", b.missing ? "bg-danger/80" : "bg-success/80")}
                  // A zero bucket keeps a hairline so the axis stays readable.
                  style={{
                    height: count === 0 ? 1 : Math.max(3, (count / max) * CHART_PX),
                    opacity: count === 0 ? 0.4 : 1,
                  }}
                />
              </span>
              <span
                aria-hidden="true"
                className="mt-1 max-w-full truncate text-[11px] text-muted-strong sm:text-[13px]"
              >
                {b.label}
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
