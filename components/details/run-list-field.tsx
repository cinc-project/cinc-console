"use client";

import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "./primitives";
import { RunListPicker, type LoadRunListChoices } from "./run-list-picker";
import { useReorderFocus } from "./use-reorder-focus";

/**
 * Controlled, ordered run-list editor — add / remove / reorder, with no save
 * chrome. Run lists are ordered (Chef applies them top to bottom), so it's an
 * `<ol>`. Used by RunListEditor (which adds the save lifecycle) and by the
 * create form (which collects it into a draft). Every change is reported
 * through `onChange`.
 */
export function RunListField({
  items,
  onChange,
  disabled = false,
  environment,
  loadChoices,
}: {
  items: string[];
  onChange: (items: string[]) => void;
  disabled?: boolean;
  /** Whose cookbook versions the recipe suggestions come from. */
  environment?: string;
  loadChoices: LoadRunListChoices;
}) {
  const entryRef = useRef<HTMLInputElement>(null);
  const { listRef, moved } = useReorderFocus();

  function removeAt(i: number) {
    onChange(items.filter((_, idx) => idx !== i));
    entryRef.current?.focus(); // the pressed button is about to disappear
  }

  function move(i: number, delta: -1 | 1) {
    const j = i + delta;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    moved(j, delta);
    onChange(next);
  }

  return (
    <>
      {items.length === 0 ? (
        <EmptyState>Empty run list. Add an entry below.</EmptyState>
      ) : (
        <ol ref={listRef} className="space-y-1.5">
          {items.map((item, i) => (
            <li
              key={`${item}-${i}`}
              className="flex items-center gap-2 rounded bg-surface-2 px-3 py-1.5"
            >
              <span
                aria-hidden="true"
                className="w-6 select-none font-mono text-sm tabular-nums text-muted-strong"
              >
                {i + 1}.
              </span>
              <span className="min-w-0 flex-1 break-all font-mono text-sm text-text">{item}</span>
              <Button
                variant="ghost"
                className="px-2"
                data-move="up"
                disabled={disabled || i === 0}
                aria-label={`Move ${item} up`}
                onClick={() => move(i, -1)}
              >
                <span className="text-muted-strong">↑</span>
              </Button>
              <Button
                variant="ghost"
                className="px-2"
                data-move="down"
                disabled={disabled || i === items.length - 1}
                aria-label={`Move ${item} down`}
                onClick={() => move(i, 1)}
              >
                <span className="text-muted-strong">↓</span>
              </Button>
              <Button
                variant="danger-ghost"
                className="px-2"
                disabled={disabled}
                aria-label={`Remove ${item}`}
                onClick={() => removeAt(i)}
              >
                ✕
              </Button>
            </li>
          ))}
        </ol>
      )}

      <RunListPicker
        inputRef={entryRef}
        exclude={items}
        environment={environment}
        loadChoices={loadChoices}
        onAdd={(entry) => onChange([...items, entry])}
        disabled={disabled}
      />
    </>
  );
}
