"use client";

import { useEffect, useId, useState, type KeyboardEvent, type Ref } from "react";
import { Input } from "@/components/ui/input";
import { IconWarning } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import type { RunListChoice } from "@/lib/cinc/run-list-choices";

export type LoadRunListChoices = (environment: string) => Promise<RunListChoice[]>;

const MAX_SHOWN = 8;
const AS_TYPED = "Use exactly what you typed · not checked";

/**
 * Type-ahead for a run list entry: the org's roles and the recipes an
 * environment allows, or exactly what was typed. An ARIA combobox: focus stays
 * in the box, the arrows move through the list and Enter adds. The list is part
 * of the page and stays while there's text, so nothing below it is covered, or
 * moves as it's being clicked.
 */
export function RunListPicker({
  exclude,
  environment = "_default",
  loadChoices,
  onAdd,
  check,
  disabled = false,
  inputRef,
}: {
  /** Entries already in the list. */
  exclude: string[];
  environment?: string;
  loadChoices: LoadRunListChoices;
  onAdd: (entry: string) => void;
  /** Why a typed entry can't be used, or null. Left out, anything goes. */
  check?: (entry: string) => string | null;
  disabled?: boolean;
  inputRef: Ref<HTMLInputElement>;
}) {
  const id = useId();
  const [value, setValue] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<{ environment: string; choices: RunListChoice[] } | null>(
    null,
  );

  useEffect(() => {
    let current = true;
    void loadChoices(environment)
      .catch(() => [])
      .then((choices) => {
        if (current) setLoaded({ environment, choices });
      });
    return () => {
      current = false;
    };
  }, [environment, loadChoices]);

  const typed = value.trim();
  const needle = typed.toLowerCase();
  // Another environment's recipes are not choices for this one.
  const choices = loaded?.environment === environment ? loaded.choices : [];
  const matches = typed
    ? choices
        .filter((c) => c.entry.toLowerCase().includes(needle) && !exclude.includes(c.entry))
        .slice(0, MAX_SHOWN)
    : [];
  const offerTyped =
    typed !== "" &&
    !exclude.includes(typed) &&
    !matches.some((m) => m.entry === typed) &&
    !check?.(typed);
  const options = offerTyped ? [...matches, { entry: typed, detail: AS_TYPED }] : matches;
  const shown = open && options.length > 0;
  const at = Math.min(active, options.length - 1);

  function add(entry: string) {
    onAdd(entry);
    setValue("");
    setActive(0);
    setError(null);
    setOpen(false);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (options.length === 0) return;
      e.preventDefault();
      if (!shown) setOpen(true);
      else setActive((at + (e.key === "ArrowDown" ? 1 : options.length - 1)) % options.length);
    } else if (e.key === "Escape" && shown) {
      // Only the list: a dialog around it shouldn't close too.
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    } else if (e.key === "Enter") {
      e.preventDefault(); // never submits a form around it
      if (!typed) return;
      if (shown) add(options[at].entry);
      else if (exclude.includes(typed)) setError(`${typed} is already in the run list.`);
      else if (check?.(typed)) setError(check(typed));
      else add(typed);
    }
  }

  return (
    <div className="space-y-1.5">
      <label htmlFor={`${id}-input`} className="block text-sm text-muted">
        Add a recipe or role
      </label>
      <div>
        <Input
          ref={inputRef}
          id={`${id}-input`}
          role="combobox"
          aria-expanded={shown}
          aria-controls={shown ? `${id}-list` : undefined}
          aria-autocomplete="list"
          aria-activedescendant={shown ? `${id}-${at}` : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setActive(0);
            setError(null);
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
          disabled={disabled}
          autoComplete="off"
          spellCheck={false}
          className="py-2.5 font-mono"
        />
        {shown && (
          <ul
            id={`${id}-list`}
            role="listbox"
            aria-label="Recipes and roles"
            className="mt-1.5 max-h-96 overflow-y-auto rounded-md border border-border bg-surface p-1 shadow-[var(--shadow-md)]"
          >
            {options.map((o, i) => (
              <li
                key={o.detail === AS_TYPED ? "typed" : o.entry}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === at}
                // Keeps focus in the box.
                onMouseDown={(e) => e.preventDefault()}
                onMouseMove={() => setActive(i)}
                onClick={() => add(o.entry)}
                className={cn(
                  "flex cursor-pointer flex-wrap items-baseline justify-between gap-x-4 rounded border-2 px-2.5 py-1.5 text-sm",
                  i === at ? "border-link bg-surface-2" : "border-transparent",
                )}
              >
                <span className="break-all font-mono">{o.entry}</span>
                <span className="text-xs text-muted-strong">{o.detail}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p role="status" className="sr-only">
        {shown ? `${options.length} choice${options.length === 1 ? "" : "s"}` : ""}
      </p>
      {error && (
        <p id={`${id}-error`} role="alert" className="flex items-center gap-2 text-sm text-danger">
          <span aria-hidden="true">
            <IconWarning />
          </span>
          {error}
        </p>
      )}
    </div>
  );
}
