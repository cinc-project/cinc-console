"use client";

import { useId, useRef } from "react";
import { RunListPicker, type LoadRunListChoices } from "@/components/details/run-list-picker";
import { useReorderFocus } from "@/components/details/use-reorder-focus";
import { runListEntryError } from "@/lib/bootstrap/validate";
import { cn } from "@/lib/utils";

/** An entry lands verbatim in a shell command, so unlike elsewhere it's checked. */
function checkEntry(entry: string): string | null {
  return runListEntryError(entry)
    ? "Use role[NAME] or recipe[COOKBOOK], optionally recipe[COOKBOOK::RECIPE@VERSION]."
    : null;
}

function kindOf(entry: string): "role" | "recipe" {
  return entry.startsWith("role[") ? "role" : "recipe";
}

function nameOf(entry: string): string {
  return entry.slice(entry.indexOf("[") + 1, -1);
}

function ArrowIcon({ up }: { up: boolean }) {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
      <path d={up ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"} />
    </svg>
  );
}

function RemoveIcon() {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

const iconButton =
  "inline-flex h-8 w-8 items-center justify-center rounded text-muted hover:bg-surface-2 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link disabled:opacity-30 disabled:hover:bg-transparent";

/**
 * An ordered run list (roles and recipes run top to bottom) with reorder and
 * remove controls, and a picker that suggests the org's roles and the recipes
 * the environment allows, or takes any valid entry typed in full
 * (`recipe[apt::x@1.2]`).
 */
export function RunListEditor({
  entries,
  onChange,
  environment,
  loadChoices,
  disabled = false,
}: {
  entries: string[];
  onChange: (entries: string[]) => void;
  environment: string;
  loadChoices: LoadRunListChoices;
  disabled?: boolean;
}) {
  const id = useId();
  const queryRef = useRef<HTMLInputElement>(null);
  const { listRef, moved } = useReorderFocus();

  function move(i: number, by: -1 | 1) {
    const next = entries.slice();
    [next[i], next[i + by]] = [next[i + by], next[i]];
    moved(i + by, by);
    onChange(next);
  }

  return (
    <div className="space-y-3">
      <p id={`${id}-label`} className="text-sm text-muted">
        Run list <span className="text-xs">· runs top to bottom</span>
      </p>
      {entries.length > 0 ? (
        <ol
          ref={listRef}
          aria-labelledby={`${id}-label`}
          className="divide-y divide-border overflow-hidden rounded-md border border-border"
        >
          {entries.map((entry, i) => (
            <li key={entry} className="flex items-center gap-2 bg-bg py-1 pl-3 pr-1">
              <span className="w-5 text-xs text-muted">{i + 1}</span>
              <span
                className={cn(
                  "rounded-full border px-2 py-0.5 text-xs",
                  kindOf(entry) === "role" ? "border-link/50 text-link" : "border-success/50 text-success",
                )}
              >
                {kindOf(entry)}
              </span>
              <span className="truncate font-mono text-sm">{nameOf(entry)}</span>
              <span className="ml-auto flex">
                <button
                  type="button"
                  className={iconButton}
                  data-move="up"
                  aria-label={`Move ${entry} up`}
                  disabled={disabled || i === 0}
                  onClick={() => move(i, -1)}
                >
                  <ArrowIcon up />
                </button>
                <button
                  type="button"
                  className={iconButton}
                  data-move="down"
                  aria-label={`Move ${entry} down`}
                  disabled={disabled || i === entries.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <ArrowIcon up={false} />
                </button>
                <button
                  type="button"
                  className={iconButton}
                  aria-label={`Remove ${entry}`}
                  disabled={disabled}
                  onClick={() => {
                    onChange(entries.filter((x) => x !== entry));
                    queryRef.current?.focus(); // this button is about to disappear
                  }}
                >
                  <RemoveIcon />
                </button>
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="rounded-md border border-dashed border-border p-3 text-sm text-muted">
          Empty. The node checks in but runs nothing.
        </p>
      )}

      {!disabled && (
        <RunListPicker
          inputRef={queryRef}
          exclude={entries}
          environment={environment}
          loadChoices={loadChoices}
          onAdd={(entry) => onChange([...entries, entry])}
          check={checkEntry}
        />
      )}
    </div>
  );
}
