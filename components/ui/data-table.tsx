import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * A bordered table that scrolls inside its own box when the screen is narrow,
 * so the page itself never does (WCAG 1.4.10). The box takes focus, because a
 * keyboard user has no other way to scroll a table without links in it.
 */
export function DataTable({
  caption,
  columns,
  children,
  className,
}: {
  /** Names the table for screen readers. */
  caption: string;
  columns: { label: string; className?: string }[];
  /** The `<tr>`s, built from `Cell`. */
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="region"
      aria-label={caption}
      tabIndex={0}
      className={cn(
        "relative overflow-x-auto rounded-md border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link",
        className,
      )}
    >
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-border text-left text-muted">
            {columns.map((c) => (
              <th key={c.label} scope="col" className={cn("px-3 py-2.5 font-medium", c.className)}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">{children}</tbody>
      </table>
    </div>
  );
}

export function Cell({
  mono = false,
  header = false,
  className,
  children,
}: {
  mono?: boolean;
  /** The cell that names its row. */
  header?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const classes = cn("px-3 py-2.5 text-left font-normal", mono && "font-mono", className);
  return header ? (
    <th scope="row" className={classes}>
      {children}
    </th>
  ) : (
    <td className={classes}>{children}</td>
  );
}
