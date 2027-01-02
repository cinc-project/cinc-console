"use client";

import { useRouter } from "next/navigation";
import { useId, useTransition, type ReactNode } from "react";

/**
 * The two sides being compared. Choosing one updates the page in place, and the
 * select keeps focus; the result is announced by the page's status line.
 */
export function SideSelects({
  from,
  to,
  labels = ["From", "To"],
  children,
}: {
  /** "" while that side is still to be chosen. */
  from: string;
  to: string;
  labels?: [string, string];
  /** The `<option>`s, the same for both. */
  children: ReactNode;
}) {
  const router = useRouter();
  const id = useId();
  const [pending, startTransition] = useTransition();

  function go(next: { from: string; to: string }) {
    const given = Object.entries(next).filter(([, value]) => value !== "");
    startTransition(() => {
      router.push(`?${new URLSearchParams(given)}`, { scroll: false });
    });
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2" aria-busy={pending}>
      {(
        [
          ["from", labels[0], from, (v: string) => go({ from: v, to })],
          ["to", labels[1], to, (v: string) => go({ from, to: v })],
        ] as const
      ).map(([side, label, value, onChange]) => (
        <div key={side} className="min-w-0 space-y-1.5">
          <label htmlFor={`${id}-${side}`} className="block text-sm text-muted">
            {label}
          </label>
          <select
            id={`${id}-${side}`}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="w-full rounded-md border border-control bg-bg px-3 py-2.5 font-mono text-sm text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link"
          >
            {value === "" && (
              <option value="" disabled>
                Choose…
              </option>
            )}
            {children}
          </select>
        </div>
      ))}
    </div>
  );
}
