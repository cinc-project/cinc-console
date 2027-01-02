import { cn } from "@/lib/utils";

/**
 * How far a revision got, as one bar. Decorative: every place that shows it
 * gives the same counts in words, so it's hidden from assistive technology.
 */
export function RolloutBar({
  on,
  other,
  none,
  className,
}: {
  on: number;
  other: number;
  none: number;
  className?: string;
}) {
  const parts = [
    { key: "on", count: on, color: "bg-success" },
    { key: "other", count: other, color: "bg-warn" },
    { key: "none", count: none, color: "bg-control" },
  ].filter((p) => p.count > 0);
  return (
    <div
      aria-hidden="true"
      className={cn("flex gap-0.5 overflow-hidden rounded bg-border", className ?? "h-2")}
    >
      {parts.map((p) => (
        <span key={p.key} className={cn("min-w-1", p.color)} style={{ flexGrow: p.count, flexBasis: 0 }} />
      ))}
    </div>
  );
}

/** "6 on another revision, 2 not reported", or that there's nothing to say. */
export function rolloutNote(r: { total: number; other: number; none: number }): string {
  if (r.total === 0) return "No nodes in this group run it";
  const parts = [
    r.other > 0 && `${r.other} on another revision`,
    r.none > 0 && `${r.none} not reported`,
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : "Every node has run it";
}
