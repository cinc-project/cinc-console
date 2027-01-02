"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Cell, DataTable } from "@/components/ui/data-table";
import { RevisionId, compareHref, policyHref, revisionHref } from "@/components/revision-id";
import { relativeAgo } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { ActionResult } from "@/lib/cinc/action";
import type { Rollout, RolloutRow, RolloutState } from "@/lib/cinc/rollout";
import { PromoteButton, type GroupPin, type PromoteActions } from "./promote-dialog";
import { RolloutBar, rolloutNote } from "./rollout-bar";
import { RolloutStatus } from "./rollout-status";

/** Bounds the DOM; the counts are always the full totals. */
const MAX_ROWS = 200;
/** How many nodes a phone lists before "Show all". */
const PHONE_ROWS = 4;
/** A phone shows few rows, so it leads with the nodes that need someone. */
const PHONE_ORDER: RolloutState[] = ["failing", "offline", "missing", "waiting", "on"];

function behindText(r: Rollout): string {
  const { waiting, failing, offline, missing } = r.behind;
  return [
    waiting > 0 && `${waiting} waiting`,
    failing > 0 && `${failing} likely failing`,
    offline > 0 && `${offline} offline`,
    missing > 0 && `${missing} missing`,
  ]
    .filter(Boolean)
    .join(", ");
}

function checkInText(row: RolloutRow, now: number): string {
  return row.ohaiTime === null ? "Never" : relativeAgo(now - row.ohaiTime * 1000);
}

function Figure({ label, count, color }: { label: string; count: number; color: string }) {
  return (
    <div className="rounded-md bg-surface-2 px-4 py-3">
      <dt className="flex items-center gap-2 text-sm text-muted">
        <span aria-hidden="true" className={cn("h-2.5 w-2.5 rounded-sm", color)} />
        {label}
      </dt>
      <dd className="text-3xl font-semibold tabular-nums">{count}</dd>
    </div>
  );
}

/**
 * One policy pinned in a group: how far its revision got, which nodes are
 * behind and why, and the ways to change the pin.
 */
export function PinnedPolicy({
  org,
  group,
  policy,
  revision,
  rollout,
  rolloutError,
  now,
  groups,
  revisions,
  promote,
  onRemove,
}: {
  org: string;
  group: string;
  policy: string;
  revision: string;
  rollout: Rollout | null;
  /** Why there is no rollout. */
  rolloutError?: string;
  now: number;
  /** Every group's pin of this policy. */
  groups: GroupPin[];
  /** Every revision of it; with only the pinned one, there's nothing to change to. */
  revisions: string[];
  promote: PromoteActions;
  onRemove: () => Promise<ActionResult>;
}) {
  const router = useRouter();
  const showTotal = rollout?.total === 1 ? "Show the node" : `Show all ${rollout?.total} nodes`;
  const [showAll, setShowAll] = useState(false);
  // A phone starts with the first few of the nodes behind.
  const [allBehind, setAllBehind] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const canChange = revisions.some((r) => r !== revision);

  function remove() {
    setConfirm(false);
    setError(null);
    startTransition(async () => {
      const res = await onRemove();
      if ("ok" in res) router.refresh();
      else
        setError(
          res.error === "forbidden"
            ? "You don't have permission to change this policy group."
            : res.error,
        );
    });
  }

  const rows = rollout
    ? (showAll ? rollout.rows : rollout.rows.filter((r) => r.state !== "on")).slice(0, MAX_ROWS)
    : [];
  const phoneRows = [...rows].sort(
    (a, b) => PHONE_ORDER.indexOf(a.state) - PHONE_ORDER.indexOf(b.state),
  );
  const moreBehind = !showAll && !allBehind && rows.length > PHONE_ROWS;
  const contact = rollout?.hasContact ?? false;

  return (
    <Card flush className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 max-sm:contents">
        <div className="text-sm">
          <h2 className="text-base font-semibold">
            <Link href={policyHref(org, policy)} className="break-all text-link hover:underline">
              {policy}
            </Link>
          </h2>
          <p className="text-muted">
            Pinned to{" "}
            <Link href={revisionHref(org, policy, revision)} className="text-text hover:text-link max-sm:text-muted">
              <RevisionId revision={revision} />
            </Link>
          </p>
        </div>
        {/* On a phone these come after the numbers, as the design has them. */}
        <div className="flex flex-wrap items-center gap-2 max-sm:order-2 max-sm:flex-row-reverse max-sm:justify-end">
          {canChange && (
            <Link
              href={compareHref(org, policy, { from: { group } })}
              aria-label={`Compare ${policy} revisions`}
              className={buttonClass("secondary")}
            >
              Compare
            </Link>
          )}
          <Button
            variant="danger-ghost"
            className="max-sm:-order-1"
            disabled={pending}
            aria-label={`Remove ${policy} from ${group}`}
            onClick={() => setConfirm(true)}
          >
            Remove
          </Button>
          {canChange && (
            <PromoteButton
              {...promote}
              org={org}
              policy={policy}
              group={group}
              groups={groups}
              revisions={revisions}
              label="Change revision"
              ariaLabel={`Change revision of ${policy}`}
              variant="primary"
            />
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      {!rollout ? (
        <p className="text-sm text-muted max-sm:order-1">{rolloutError}</p>
      ) : (
        <>
          <p className="text-sm text-muted-strong max-sm:order-1 sm:hidden">
            <span className="mr-2 text-4xl font-semibold tabular-nums text-text">{rollout.on}</span>
            of {rollout.total} node{rollout.total === 1 ? "" : "s"} on it
          </p>
          <RolloutBar {...rollout} className="h-3 max-sm:order-1" />
          <p className="text-sm text-muted-strong max-sm:order-1 sm:hidden">{rolloutNote(rollout)}</p>
          <dl className="hidden grid-cols-3 gap-3 sm:grid">
            <Figure label="On the pinned revision" count={rollout.on} color="bg-success" />
            <Figure label="On another revision" count={rollout.other} color="bg-warn" />
            <Figure label="Not reported" count={rollout.none} color="bg-control" />
          </dl>

          <div className="space-y-3 max-sm:order-3">
            <h3 className="text-sm font-semibold">
              {/* Not on the heading itself: a role would replace "heading". */}
              <span role="status">
              {rollout.total === 0 ? (
                "No nodes in this group run this policy yet"
              ) : showAll ? (
                `All ${rollout.total} nodes`
              ) : rollout.behindTotal === 0 ? (
                "Every node has run the pinned revision"
              ) : (
                <>
                  {rollout.behindTotal} node{rollout.behindTotal === 1 ? "" : "s"} behind
                  <span className="max-sm:sr-only">: {behindText(rollout)}</span>
                </>
              )}
              </span>
            </h3>

            {rows.length > 0 && (
              <>
                <ul
                  aria-label={`Nodes running ${policy}`}
                  className="divide-y divide-border border-t border-border text-sm sm:hidden"
                >
                  {(showAll || allBehind ? phoneRows : phoneRows.slice(0, PHONE_ROWS)).map((r) => (
                    <li key={r.name} className="space-y-1 py-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-x-3">
                        <Link
                          href={`/orgs/${encodeURIComponent(org)}/nodes/${encodeURIComponent(r.name)}`}
                          className="break-all font-mono text-link hover:underline"
                        >
                          {r.name}
                        </Link>
                        <RolloutStatus state={r.state} />
                      </div>
                      <div className="flex flex-wrap justify-between gap-x-3 text-muted">
                        <span>
                          {r.revision ? (
                            <>
                              Ran <RevisionId revision={r.revision} />
                            </>
                          ) : (
                            "No revision reported"
                          )}
                        </span>
                        <span>
                          <span className="sr-only">Last check-in: </span>
                          {checkInText(r, now)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
                <DataTable
                  caption={`Nodes running ${policy}`}
                  className="hidden sm:block"
                  columns={[
                    { label: "Node", className: "w-1/5" },
                    { label: "Last ran revision" },
                    { label: "Last check-in" },
                    ...(contact ? [{ label: "Last contact" }] : []),
                    { label: "Status" },
                  ]}
                >
                  {rows.map((r) => (
                    <tr key={r.name}>
                      <Cell header mono>
                        <Link
                          href={`/orgs/${encodeURIComponent(org)}/nodes/${encodeURIComponent(r.name)}`}
                          className="text-link hover:underline"
                        >
                          {r.name}
                        </Link>
                      </Cell>
                      <Cell>
                        {r.revision ? (
                          <Link
                            href={revisionHref(org, policy, r.revision)}
                            className="text-link hover:underline"
                          >
                            <RevisionId revision={r.revision} />
                          </Link>
                        ) : (
                          <span className="text-muted">None reported</span>
                        )}
                      </Cell>
                      <Cell className="whitespace-nowrap">{checkInText(r, now)}</Cell>
                      {contact && (
                        <Cell className="whitespace-nowrap">
                          {r.lastContact === null
                            ? "Not heard from"
                            : relativeAgo(now - r.lastContact)}
                        </Cell>
                      )}
                      <Cell>
                        <RolloutStatus state={r.state} />
                      </Cell>
                    </tr>
                  ))}
                </DataTable>
              </>
            )}

            {rollout.total > 0 && (
              <p className="text-sm text-muted">
                <span className="max-sm:hidden">
                  A node reports a revision only after a successful run. One that keeps failing
                  stays on its old revision here.{" "}
                </span>
                {showAll && rollout.total > MAX_ROWS && `Showing the first ${MAX_ROWS}. `}
                {(showAll || rollout.total > rows.length) && (
                  <button
                    type="button"
                    onClick={() => setShowAll(!showAll)}
                    className="rounded text-link underline hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link max-sm:hidden"
                  >
                    {showAll ? "Show only nodes behind" : showTotal}
                  </button>
                )}
                {(showAll || moreBehind || rollout.total > rows.length) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (moreBehind) setAllBehind(true);
                      else {
                        setShowAll(!showAll);
                        setAllBehind(false);
                      }
                    }}
                    className="rounded text-link underline hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link sm:hidden"
                  >
                    {moreBehind
                      ? `Show all ${rows.length}`
                      : showAll
                        ? "Show fewer"
                        : showTotal}
                  </button>
                )}
              </p>
            )}
          </div>
        </>
      )}

      <ConfirmDialog
        open={confirm}
        title={`Remove ${policy} from ${group}?`}
        confirmLabel="Remove from group"
        confirmVariant="danger"
        onConfirm={remove}
        onCancel={() => setConfirm(false)}
      >
        Nodes in <span className="font-mono">{group}</span> that run{" "}
        <span className="font-mono">{policy}</span> can&apos;t fetch it until a revision is
        promoted or pushed to the group again. The policy and its revisions are kept.
      </ConfirmDialog>
    </Card>
  );
}
