"use client";

import { useEffect, useId, useState } from "react";
import { FormDialog } from "@/components/ui/form-dialog";
import { Input } from "@/components/ui/input";
import { WarningBox } from "@/components/ui/warning-box";
import { tagError, type BulkOperation } from "@/lib/bulk-nodes";
import { count, list } from "@/lib/wording";
import type { FoundNode } from "@/lib/cinc/search-nodes";

type Props = {
  nodes: FoundNode[];
  onRun: (names: string[], op: BulkOperation) => void;
  onCancel: () => void;
};

/** The nodes an action is about, each with what matters for it. */
function NodeList({ rows }: { rows: { name: string; note: string }[] }) {
  return (
    <ul
      aria-label="Nodes this applies to"
      tabIndex={0}
      className="max-h-56 divide-y divide-border overflow-y-auto rounded-md border border-border bg-bg text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link"
    >
      {rows.map((r) => (
        <li key={r.name} className="flex flex-wrap justify-between gap-x-3 gap-y-1 px-3 py-2">
          <span className="min-w-0 break-all font-mono">{r.name}</span>
          <span className="text-muted">{r.note}</span>
        </li>
      ))}
    </ul>
  );
}

const names = (nodes: FoundNode[]) => nodes.map((n) => n.name);

export function DeleteNodesDialog({
  nodes,
  onRun,
  onCancel,
  checkIn,
  loadClientNames,
}: Props & {
  checkIn: (n: FoundNode) => string;
  loadClientNames: () => Promise<string[] | null>;
}) {
  const id = useId();
  const n = nodes.length;
  const [typed, setTyped] = useState("");
  const [alsoClients, setAlsoClients] = useState(true);
  // undefined while loading; null when they can't be listed.
  const [clientNames, setClientNames] = useState<string[] | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    loadClientNames().then(
      (v) => live && setClientNames(v),
      () => live && setClientNames(null),
    );
    return () => {
      live = false;
    };
  }, [loadClientNames]);
  const known = new Set(clientNames ?? []);
  const paired = nodes.filter((node) => known.has(node.name)).length;
  const what = count(n, "node");

  return (
    <FormDialog
      title={`Delete ${what}?`}
      submitLabel={`Delete ${what}`}
      submitVariant="danger"
      canSubmit={typed.trim() === String(n) && clientNames !== undefined}
      onSubmit={() => onRun(names(nodes), { kind: "delete", alsoClients: paired > 0 && alsoClients })}
      onCancel={onCancel}
      wide
    >
      <NodeList
        rows={nodes.map((node) => {
          const ago = checkIn(node);
          return { name: node.name, note: ago === "Never" ? "Never checked in" : `Last check-in ${ago}` };
        })}
      />
      {clientNames === undefined ? (
        <p role="status" className="text-sm text-muted">
          Looking for their clients…
        </p>
      ) : clientNames === null ? (
        <p className="text-sm text-muted">
          Their clients may still exist, but you can&apos;t list clients, so they can&apos;t be
          deleted here.
        </p>
      ) : (
        paired > 0 && (
          <div className="flex items-start gap-2.5 text-sm">
            <input
              id={`${id}-clients`}
              type="checkbox"
              checked={alsoClients}
              onChange={(e) => setAlsoClients(e.target.checked)}
              aria-describedby={`${id}-clients-hint`}
              className="mt-0.5 h-[18px] w-[18px] accent-primary"
            />
            <div>
              <label htmlFor={`${id}-clients`}>
                Also delete their {count(paired, "client")}
              </label>
              <p id={`${id}-clients-hint`} className="text-muted">
                Otherwise their keys keep working.
              </p>
            </div>
          </div>
        )
      )}
      <div className="space-y-1.5">
        <label htmlFor={`${id}-confirm`} className="block text-sm text-muted">
          Type {n} to confirm
        </label>
        <Input
          id={`${id}-confirm`}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          inputMode="numeric"
          autoComplete="off"
          className="font-mono"
        />
      </div>
      <p className="text-sm text-muted">This cannot be undone.</p>
    </FormDialog>
  );
}

export function MoveNodesDialog({
  nodes,
  onRun,
  onCancel,
  loadEnvironments,
}: Props & { loadEnvironments: () => Promise<string[]> }) {
  const id = useId();
  const [environment, setEnvironment] = useState("");
  const [choices, setChoices] = useState<string[] | null>(null);
  useEffect(() => {
    let live = true;
    loadEnvironments().then(
      (v) => live && setChoices(v),
      () => live && setChoices([]),
    );
    return () => {
      live = false;
    };
  }, [loadEnvironments]);
  const withPolicy = nodes.filter((n) => n.policyName !== null);
  const rest = nodes.filter((n) => n.policyName === null);
  const moving = rest.filter((n) => n.environment !== environment);

  return (
    <FormDialog
      title={`Move ${count(nodes.length, "node")} to an environment`}
      submitLabel={environment ? `Move ${count(moving.length, "node")}` : "Move"}
      canSubmit={environment !== "" && moving.length > 0}
      onSubmit={() => onRun(names(moving), { kind: "move", environment })}
      onCancel={onCancel}
      wide
    >
      <div className="space-y-1.5">
        <label htmlFor={`${id}-env`} className="block text-sm text-muted">
          Environment
        </label>
        <select
          id={`${id}-env`}
          value={environment}
          onChange={(e) => setEnvironment(e.target.value)}
          className="w-full rounded-md border border-control bg-bg px-3 py-2.5 font-mono text-sm text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link"
        >
          <option value="" disabled>
            {choices === null ? "Loading…" : "Choose…"}
          </option>
          {choices?.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        {choices?.length === 0 && (
          <p role="alert" className="text-sm text-danger">
            The environments couldn&apos;t be read.
          </p>
        )}
      </div>
      {rest.length > 0 && (
        <NodeList
          rows={rest.map((n) => ({
            name: n.name,
            note: !environment
              ? (n.environment ?? "_default")
              : n.environment === environment
                ? "Already there"
                : `${n.environment ?? "_default"} → ${environment}`,
          }))}
        />
      )}
      {withPolicy.length > 0 && (
        <WarningBox title={`${count(withPolicy.length, "node")} will be skipped`}>
          <p>
            {withPolicy.length > 3 ? "They" : list(names(withPolicy))}{" "}
            {withPolicy.length === 1 ? "uses" : "use"} a policy, so an environment has no effect on{" "}
            {withPolicy.length === 1 ? "it" : "them"}.
          </p>
        </WarningBox>
      )}
      <p className="text-sm text-muted">
        The nodes pick this up on their next run. Each one is read again just before it&apos;s saved.
      </p>
    </FormDialog>
  );
}

export function TagNodesDialog({
  nodes,
  onRun,
  onCancel,
  kind,
  loadTags,
}: Props & { kind: "add-tag" | "remove-tag"; loadTags: () => Promise<string[]> }) {
  const id = useId();
  const [tag, setTag] = useState("");
  const [choices, setChoices] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    // Suggestions only; any tag can be typed.
    loadTags().then(
      (v) => live && setChoices(v),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [loadTags]);
  const problem = tag.trim() ? tagError(tag) : null;
  const what = count(nodes.length, "node");
  const add = kind === "add-tag";
  return (
    <FormDialog
      title={add ? `Add a tag to ${what}` : `Remove a tag from ${what}`}
      submitLabel={add ? "Add tag" : "Remove tag"}
      canSubmit={tagError(tag) === null}
      error={problem}
      onSubmit={() => onRun(names(nodes), { kind, tag: tag.trim() })}
      onCancel={onCancel}
    >
      <div className="space-y-1.5">
        <label htmlFor={`${id}-tag`} className="block text-sm text-muted">
          Tag
        </label>
        <Input
          id={`${id}-tag`}
          value={tag}
          onChange={(e) => setTag(e.target.value)}
          list={`${id}-tags`}
          autoComplete="off"
          aria-describedby={`${id}-tag-hint`}
        />
        <datalist id={`${id}-tags`}>
          {choices.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <p id={`${id}-tag-hint`} className="text-sm text-muted">
          {add ? "Nodes that already have it stay as they are." : "Nodes without it stay as they are."}
        </p>
      </div>
    </FormDialog>
  );
}
