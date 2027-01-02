"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, buttonClass } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Cell, DataTable } from "@/components/ui/data-table";
import { Section } from "@/components/ui/section";
import { RevisionId, compareHref, groupHref, revisionHref } from "@/components/revision-id";
import { PromoteButton, type GroupPin, type PromoteActions } from "@/components/rollout/promote-dialog";
import { useRemovalFocus } from "@/components/ui/use-removal-focus";
import { EmptyState } from "./primitives";
import type { ActionResult } from "@/lib/cinc/action";

function explain(error: string): string {
  if (error === "forbidden")
    return "You don't have permission to delete policies in this organization.";
  return error;
}

export type RevisionRow = {
  revision: string;
  /** Groups pinning it. */
  groups: string[];
  /** Nodes whose last successful run used it; null when that isn't known. */
  nodes: number | null;
};

/**
 * A policy's revisions: where each is pinned, how many nodes last ran it, and
 * what can be done with it (compare, promote, delete). Deletes go through a
 * warning dialog since they're irreversible. Deleting the last revision, or the
 * whole policy, returns to the list, where the policy no longer exists.
 */
export function PolicyRevisions({
  org,
  name,
  revisions,
  groups,
  promote,
  onDeleteRevision,
  onDeletePolicy,
}: {
  org: string;
  name: string;
  /** In the order to show them. */
  revisions: RevisionRow[];
  /** Every group a revision could be promoted to; empty hides Promote. */
  groups: GroupPin[];
  promote: PromoteActions;
  onDeleteRevision: (revision: string) => Promise<ActionResult>;
  onDeletePolicy: () => Promise<ActionResult>;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirmRevision, setConfirmRevision] = useState<string | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);

  const countRef = useRemovalFocus<HTMLSpanElement>(revisions.length);

  const pinnedIn = revisions.find((r) => r.revision === confirmRevision)?.groups ?? [];
  const listHref = `/orgs/${encodeURIComponent(org)}/policies`;

  function removeRevision(revision: string) {
    setConfirmRevision(null);
    setError(null);
    startTransition(async () => {
      const res = await onDeleteRevision(revision);
      if ("ok" in res) {
        if (revisions.length <= 1) router.push(listHref);
        else router.refresh();
      } else {
        setError(explain(res.error));
      }
    });
  }

  function removePolicy() {
    setConfirmAll(false);
    setError(null);
    startTransition(async () => {
      const res = await onDeletePolicy();
      if ("ok" in res) {
        router.push(listHref);
        router.refresh();
      } else {
        setError(explain(res.error));
      }
    });
  }

  return (
    <Section
      title="Revisions"
      description={
        <>
          <span ref={countRef} tabIndex={-1}>
            {revisions.length} revision{revisions.length === 1 ? "" : "s"}
          </span>
          . Pinned first, then any that nodes still run. The server keeps no push dates.
        </>
      }
      action={
        <Button
          variant="danger"
          onClick={() => setConfirmAll(true)}
          disabled={pending || revisions.length === 0}
        >
          Delete policy
        </Button>
      }
    >
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      {revisions.length === 0 ? (
        <EmptyState>No revisions.</EmptyState>
      ) : (
        <DataTable
          caption={`Revisions of ${name}`}
          columns={[
            { label: "Revision", className: "w-[22%]" },
            { label: "Pinned in", className: "w-[24%]" },
            { label: "Nodes that last ran it", className: "w-[22%] whitespace-nowrap" },
            { label: "Actions" },
          ]}
        >
          {revisions.map(({ revision: rev, groups: pinned, nodes }) => (
            <tr key={rev}>
              <Cell header>
                <Link href={revisionHref(org, name, rev)} className="text-link hover:underline">
                  <RevisionId revision={rev} />
                </Link>
              </Cell>
              <Cell>
                {pinned.length === 0 ? (
                  <span className="text-muted">Not pinned</span>
                ) : (
                  <span className="flex flex-wrap gap-1">
                    {pinned.map((g) => (
                      <Link
                        key={g}
                        href={groupHref(org, g)}
                        className="rounded bg-success/15 px-1.5 py-0.5 text-xs font-medium text-success hover:underline"
                      >
                        {g}
                      </Link>
                    ))}
                  </span>
                )}
              </Cell>
              <Cell className="tabular-nums">{nodes ?? "—"}</Cell>
              <Cell>
                <span className="flex items-center justify-end gap-1">
                  {revisions.length > 1 && (
                    <Link
                      href={compareHref(org, name, { to: { revision: rev } })}
                      aria-label={`Compare revision ${rev}`}
                      className={buttonClass("link")}
                    >
                      Compare
                    </Link>
                  )}
                  {groups.length > 0 && (
                    <PromoteButton
                      {...promote}
                      org={org}
                      policy={name}
                      groups={groups}
                      revision={rev}
                      label="Promote"
                      ariaLabel={`Promote revision ${rev}`}
                      variant="link"
                    />
                  )}
                  <Button
                    variant="danger-ghost"
                    disabled={pending}
                    aria-label={`Delete revision ${rev}`}
                    onClick={() => setConfirmRevision(rev)}
                  >
                    Delete
                  </Button>
                </span>
              </Cell>
            </tr>
          ))}
        </DataTable>
      )}

      <ConfirmDialog
        open={confirmRevision !== null}
        title={`Delete revision ${confirmRevision}?`}
        confirmLabel="Delete revision"
        confirmVariant="danger"
        onConfirm={() => confirmRevision && removeRevision(confirmRevision)}
        onCancel={() => setConfirmRevision(null)}
      >
        This permanently removes revision{" "}
        <span className="font-mono">{confirmRevision}</span> of{" "}
        <span className="font-mono">{name}</span> from the server. This cannot
        be undone.
        {pinnedIn.length > 0 && (
          <>
            {" "}
            It is pinned in <span className="font-mono">{pinnedIn.join(", ")}</span>, and nodes
            there can&apos;t fetch this policy until another revision is promoted or pushed.
          </>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmAll}
        title={`Delete policy ${name}?`}
        confirmLabel={`Delete all ${revisions.length} revision${revisions.length === 1 ? "" : "s"}`}
        confirmVariant="danger"
        onConfirm={removePolicy}
        onCancel={() => setConfirmAll(false)}
      >
        This permanently deletes{" "}
        <strong>
          all {revisions.length} revision{revisions.length === 1 ? "" : "s"}
        </strong>{" "}
        of <span className="font-mono">{name}</span>. This cannot be undone.
      </ConfirmDialog>
    </Section>
  );
}
