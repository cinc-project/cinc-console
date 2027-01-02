import { cn } from "@/lib/utils";
import type { RunListLine } from "@/lib/cinc/policy-lock";

/** An ordered run list diff. Each change is named in words, not only colored. */
export function RunListLines({
  lines,
  words = { added: "added", removed: "removed" },
}: {
  lines: RunListLine[];
  words?: { added: string; removed: string };
}) {
  return (
    <ol className="space-y-1.5 rounded-md border border-border bg-bg px-3 py-2.5 text-sm">
      {lines.map((l, i) => (
        <li
          key={i}
          className={cn(
            "flex flex-wrap items-baseline gap-x-2",
            l.change === "same" && "text-muted",
            l.change === "added" && "text-success",
            l.change === "removed" && "text-danger-soft",
          )}
        >
          <span aria-hidden="true" className="w-2 font-mono">
            {l.change === "added" ? "+" : l.change === "removed" ? "−" : ""}
          </span>
          <span className="min-w-0 break-all font-mono">{l.item}</span>
          {l.change !== "same" && <span>{words[l.change]}</span>}
        </li>
      ))}
    </ol>
  );
}
