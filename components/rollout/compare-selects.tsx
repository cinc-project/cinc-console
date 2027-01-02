"use client";

import { useRouter } from "next/navigation";
import { useId, useTransition } from "react";
import { shortRevision } from "@/components/revision-id";
import type { GroupPin } from "./promote-dialog";

/**
 * The two sides being compared. Choosing one updates the page in place, and the
 * select keeps focus; the result is announced by the page's status line.
 */
export function CompareSelects({
  path,
  from,
  to,
  pins,
  revisions,
}: {
  /** The compare page, without its query. */
  path: string;
  from: string;
  to: string;
  pins: GroupPin[];
  revisions: string[];
}) {
  const router = useRouter();
  const id = useId();
  const [pending, startTransition] = useTransition();

  function go(next: { from: string; to: string }) {
    startTransition(() => {
      router.push(`${path}?${new URLSearchParams(next)}`, { scroll: false }); // nosemgrep: js-express-xss
    });
  }

  const options = (
    <>
      <optgroup label="Policy groups">
        {pins
          .filter((g) => g.revision !== null)
          .map((g) => (
            <option key={g.name} value={`group:${g.name}`}>
              {g.name} · {shortRevision(g.revision ?? "")}
            </option>
          ))}
      </optgroup>
      <optgroup label="Revisions">
        {revisions.map((r) => (
          <option key={r} value={`revision:${r}`}>
            {shortRevision(r)}
          </option>
        ))}
      </optgroup>
    </>
  );

  return (
    <div className="grid gap-3 sm:grid-cols-2" aria-busy={pending}>
      {(
        [
          ["From", from, (v: string) => go({ from: v, to })],
          ["To", to, (v: string) => go({ from, to: v })],
        ] as const
      ).map(([label, value, onChange]) => (
        <div key={label} className="space-y-1.5">
          <label htmlFor={`${id}-${label}`} className="block text-sm text-muted">
            {label}
          </label>
          <select
            id={`${id}-${label}`}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="w-full rounded-md border border-control bg-bg px-3 py-2.5 font-mono text-sm text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link"
          >
            {options}
          </select>
        </div>
      ))}
    </div>
  );
}
