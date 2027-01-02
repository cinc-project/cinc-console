"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { cn } from "@/lib/utils";
import type { Org } from "@/lib/cinc/orgs";

/**
 * Shows the current organization and discloses links to the others. Not a
 * <select>: changing one by keyboard fires `change` on every arrow press in some
 * browsers, so navigating from it would leave the page before the user had
 * chosen (WCAG 3.2.2). Escape, a click outside or tabbing out closes the list.
 */
export function OrgSwitcher({
  orgs,
  mayCreate = false,
}: {
  orgs: Org[];
  /** Ends the list with a link to create one. */
  mayCreate?: boolean;
}) {
  const params = useParams<{ org?: string }>();
  const current = params?.org ?? "";
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    }
    function onPointer(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  const label = (o: Org) => o.full_name ?? o.name;
  const selected = orgs.find((o) => o.name === current);
  const currentLabel = selected ? label(selected) : current;

  return (
    <div
      ref={rootRef}
      className="relative min-w-0"
      onBlur={(e) => {
        if (open && !rootRef.current?.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-label={`Organization: ${currentLabel}`}
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => setOpen((o) => !o)}
        className="flex max-w-[9rem] items-center gap-2 rounded-md border border-control bg-bg px-2 py-1 text-sm text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link sm:max-w-xs"
      >
        <span className="truncate">{currentLabel}</span>
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          className="h-3 w-3 shrink-0"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="m3 6 5 5 5-5" />
        </svg>
      </button>
      {open && (
        <ul
          id={listId}
          aria-label="Organizations"
          className="absolute left-0 top-full z-40 mt-1 max-h-[60vh] w-max min-w-full max-w-[min(20rem,70vw)] overflow-y-auto rounded-lg border border-border bg-surface p-1 shadow-[var(--shadow-md)]"
        >
          {orgs.map((o) => {
            const isCurrent = o.name === current;
            return (
              <li key={o.name}>
                <Link
                  href={`/orgs/${encodeURIComponent(o.name)}`}
                  aria-current={isCurrent ? "true" : undefined}
                  onClick={() => {
                    setOpen(false);
                    triggerRef.current?.focus();
                  }}
                  className={cn(
                    "flex items-baseline gap-2 rounded-md px-3 py-1.5 text-sm text-text hover:bg-surface-2",
                    "focus-visible:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-link",
                    isCurrent && "font-semibold",
                  )}
                >
                  <span aria-hidden="true" className="w-3 shrink-0 text-link">
                    {isCurrent && "✓"}
                  </span>
                  <span className="min-w-0 break-words">{label(o)}</span>
                </Link>
              </li>
            );
          })}
          {mayCreate && (
            <li className="mt-1 border-t border-border pt-1">
              <Link
                href="/new-organization"
                onClick={() => setOpen(false)}
                className="flex rounded-md py-1.5 pl-8 pr-3 text-sm text-link hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-link"
              >
                New organization
              </Link>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
