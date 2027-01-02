"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { Button, buttonClass } from "@/components/ui/button";
import type { BulkOperation } from "@/lib/bulk-nodes";
import type { FoundNode } from "@/lib/cinc/search-nodes";
import { DeleteNodesDialog, MoveNodesDialog, TagNodesDialog } from "./bulk-dialogs";

export type BulkLoaders = {
  loadChoices: (key: string) => Promise<string[]>;
  loadClientNames: () => Promise<string[] | null>;
};

/** What can be done with the selected nodes. */
export function BulkBar({
  selected,
  matching,
  basePath,
  checkIn,
  loadChoices,
  loadClientNames,
  onSelectAll,
  onClear,
  onRun,
}: BulkLoaders & {
  selected: FoundNode[];
  /** How many nodes the search found. */
  matching: number;
  basePath: string;
  checkIn: (n: FoundNode) => string;
  onSelectAll: () => void;
  onClear: () => void;
  onRun: (names: string[], op: BulkOperation) => void;
}) {
  const [open, setOpen] = useState<BulkOperation["kind"] | null>(null);
  const loadEnvironments = useCallback(() => loadChoices("environment"), [loadChoices]);
  const loadTags = useCallback(() => loadChoices("tag"), [loadChoices]);
  const dialog = {
    nodes: selected,
    onCancel: () => setOpen(null),
    onRun: (names: string[], op: BulkOperation) => {
      setOpen(null);
      onRun(names, op);
    },
  };
  return (
    <div
      role="region"
      aria-label="Actions for the selected nodes"
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border border-link bg-surface-2 px-3.5 py-2.5"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <strong role="status" className="font-semibold">
          {selected.length} selected
        </strong>
        {selected.length < matching && (
          <Button variant="link" onClick={onSelectAll}>
            Select all {matching}
          </Button>
        )}
        <Button variant="link" onClick={onClear}>
          Clear
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        {selected.length === 2 && (
          <Link
            href={`${basePath}/compare?${new URLSearchParams({ from: selected[0].name, to: selected[1].name })}`}
            className={buttonClass("secondary")}
          >
            Compare
          </Link>
        )}
        <Button variant="secondary" onClick={() => setOpen("add-tag")}>
          Add tag
        </Button>
        <Button variant="secondary" onClick={() => setOpen("remove-tag")}>
          Remove tag
        </Button>
        <Button variant="secondary" onClick={() => setOpen("move")}>
          Move to environment
        </Button>
        <Button variant="danger" onClick={() => setOpen("delete")}>
          Delete
        </Button>
      </div>
      {open === "delete" && (
        <DeleteNodesDialog {...dialog} checkIn={checkIn} loadClientNames={loadClientNames} />
      )}
      {open === "move" && <MoveNodesDialog {...dialog} loadEnvironments={loadEnvironments} />}
      {(open === "add-tag" || open === "remove-tag") && (
        <TagNodesDialog {...dialog} kind={open} loadTags={loadTags} />
      )}
    </div>
  );
}
