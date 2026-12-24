import type { JsonDiffLine } from "@/lib/json-diff";

const fmt = (v: unknown) => JSON.stringify(v);

const SIGN = { added: "+", removed: "-", changed: "~" } as const;
const LABEL = { added: "Added", removed: "Removed", changed: "Changed" } as const;
const COLOR = {
  added: "text-success",
  removed: "text-danger",
  changed: "text-warn",
} as const;

/** Renders a structural JSON diff (from {@link diffJson}) as colored lines. */
export function JsonDiffView({ lines }: { lines: JsonDiffLine[] }) {
  return (
    <ul className="max-h-64 space-y-1 overflow-auto rounded-md border border-border bg-bg p-3 font-mono text-xs">
      {lines.map((line, i) => (
        <li key={`${line.path}-${i}`} className={COLOR[line.kind]}>
          <span aria-hidden="true">{SIGN[line.kind]} </span>
          <span className="sr-only">{LABEL[line.kind]} </span>
          <span className="text-text">{line.path}</span>
          {line.kind === "changed" ? (
            <>
              : {fmt(line.before)} <span aria-hidden="true" className="text-muted">&rarr;</span>
              <span className="sr-only">to</span>{" "}
              {fmt(line.after)}
            </>
          ) : (
            <>: {fmt(line.kind === "added" ? line.after : line.before)}</>
          )}
        </li>
      ))}
    </ul>
  );
}
