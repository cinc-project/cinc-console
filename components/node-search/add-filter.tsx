"use client";

import { ListFilter } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  FILTER_FIELDS,
  SEARCH_STATUSES,
  filterError,
  type FilterKey,
  type NodeFilter,
} from "@/lib/node-query";

/**
 * "+ Add filter": a panel with every field, then a box for that field's value
 * with suggestions. A disclosure, like ActionMenu: Tab moves through it and
 * Escape closes it, with focus back on the button. The panel spans the nearest
 * positioned ancestor.
 */
export function AddFilter({
  onAdd,
  loadChoices,
}: {
  onAdd: (filter: NodeFilter) => void;
  loadChoices: (key: string) => Promise<string[]>;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [field, setField] = useState<(typeof FILTER_FIELDS)[number] | null>(null);
  const [value, setValue] = useState("");
  const [choices, setChoices] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Opening the panel, or choosing a field, replaces what had focus.
  useEffect(() => {
    if (open) panelRef.current?.querySelector<HTMLElement>("input, select, button")?.focus();
  }, [open, field]);

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  function close() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  function choose(key: FilterKey) {
    const next = FILTER_FIELDS.find((f) => f.key === key) ?? null;
    setField(next);
    setValue(key === "status" ? SEARCH_STATUSES[0].value : "");
    setError(null);
    setChoices([]);
    if (key === "status" || key === "attribute") return;
    void loadChoices(key)
      .catch(() => [])
      .then(setChoices);
  }

  function add() {
    if (!field) return;
    const problem = filterError(field.key, value);
    if (problem) {
      setError(problem);
      return;
    }
    onAdd({ key: field.key, value: value.trim() });
    close();
  }

  const label = field?.key === "attribute" ? "Attribute" : field?.label;
  return (
    <div
      ref={rootRef}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          close();
        }
      }}
    >
      <Button
        ref={triggerRef}
        variant="secondary"
        aria-expanded={open}
        aria-controls={open ? `${id}-panel` : undefined}
        onClick={() => {
          setField(null);
          setOpen(!open);
        }}
      >
        <ListFilter aria-hidden="true" className="h-4 w-4" />
        Add filter
      </Button>
      {open && (
        <div
          ref={panelRef}
          id={`${id}-panel`}
          role="group"
          aria-labelledby={`${id}-title`}
          className="absolute inset-x-0 top-full z-20 mt-2 space-y-3 rounded-lg border border-border bg-surface p-4 shadow-[var(--shadow-md)]"
        >
          <h2 id={`${id}-title`} className="text-base font-semibold">
            Add filter
          </h2>
          {!field ? (
            <div className="flex flex-wrap gap-2">
              {FILTER_FIELDS.map((f) => (
                <Button key={f.key} variant="secondary" onClick={() => choose(f.key)}>
                  {f.label}
                </Button>
              ))}
            </div>
          ) : (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                add();
              }}
            >
              <div className="space-y-1.5">
                <label htmlFor={`${id}-value`} className="block text-sm text-muted">
                  {label}
                </label>
                {field.key === "status" ? (
                  <select
                    id={`${id}-value`}
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    className="w-full rounded-md border border-control bg-bg px-3 py-2 text-sm text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link"
                  >
                    {SEARCH_STATUSES.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <>
                    <Input
                      // A new field is a new box, which then takes focus.
                      key={field.key}
                      id={`${id}-value`}
                      list={choices.length ? `${id}-choices` : undefined}
                      value={value}
                      onChange={(e) => {
                        setValue(e.target.value);
                        setError(null);
                      }}
                      autoComplete="off"
                      spellCheck={false}
                      aria-invalid={error ? true : undefined}
                      aria-describedby={
                        error ? `${id}-error` : field.hint ? `${id}-hint` : undefined
                      }
                      className="font-mono"
                    />
                    <datalist id={`${id}-choices`}>
                      {choices.map((c) => (
                        <option key={c} value={c} />
                      ))}
                    </datalist>
                  </>
                )}
                {error ? (
                  <p id={`${id}-error`} role="alert" className="text-sm text-danger">
                    {error}
                  </p>
                ) : (
                  field.hint && (
                    <p id={`${id}-hint`} className="text-xs text-muted">
                      {field.hint}
                    </p>
                  )
                )}
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="secondary" type="button" onClick={() => setField(null)}>
                  Back
                </Button>
                <Button type="submit">Add</Button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
