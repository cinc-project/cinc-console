import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { Section } from "@/components/ui/section";
import { RevisionId, groupHref, revisionHref } from "@/components/revision-id";
import type { Rollout } from "@/lib/cinc/rollout";
import { PromoteButton, type GroupPin, type PromoteActions } from "./promote-dialog";
import { canPromote } from "./can-promote";
import { RolloutBar, rolloutNote } from "./rollout-bar";

export type GroupRollout = {
  group: string;
  revision: string;
  /** null when the node search was refused. */
  rollout: Rollout | null;
};

/**
 * One card per group pinning the policy: the revision, and how many nodes
 * finished a run with it. A group that's done offers the next step, promoting
 * its revision; one that isn't links to the nodes that are behind.
 */
export function WhereItRuns({
  org,
  policy,
  items,
  groups,
  promote,
}: {
  org: string;
  policy: string;
  items: GroupRollout[];
  groups: GroupPin[];
  promote: PromoteActions;
}) {
  return (
    <Section
      title="Where it runs"
      description="The revision each group is pinned to, and how many nodes finished a run with it."
    >
      {items.length === 0 ? (
        <p className="text-sm text-muted">
          No policy group pins this policy, so no node can fetch it.
        </p>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,17.5rem),1fr))] gap-3">
          {items.map(({ group, revision, rollout }) => (
            <li
              key={group}
              className="flex flex-col items-start gap-2 rounded-md border border-border bg-surface-2 p-3.5 text-sm"
            >
              <div className="flex w-full flex-wrap justify-between gap-x-3">
                <h3 className="min-w-0">
                  <Link
                    href={groupHref(org, group)}
                    className="break-all font-mono font-medium text-link hover:underline"
                  >
                    {group}
                  </Link>
                </h3>
                <Link
                  href={revisionHref(org, policy, revision)}
                  className="text-link hover:underline"
                >
                  <RevisionId revision={revision} />
                </Link>
              </div>
              {rollout ? (
                <>
                  <p className="text-muted-strong">
                    <span className="mr-2 text-3xl font-semibold tabular-nums text-text">
                      {rollout.on}
                    </span>
                    of {rollout.total} node{rollout.total === 1 ? "" : "s"} on it
                  </p>
                  <RolloutBar {...rollout} className="h-2 w-full" />
                  <p className="text-muted-strong">{rolloutNote(rollout)}</p>
                </>
              ) : (
                <p className="text-muted">You don&apos;t have permission to see its nodes.</p>
              )}
              {rollout && rollout.behindTotal > 0 ? (
                <Link href={groupHref(org, group)} className={buttonClass("secondary", "mt-auto")}>
                  See the {rollout.behindTotal} behind{" "}
                  <span className="sr-only">in {group}</span>
                </Link>
              ) : (
                canPromote(groups, revision) && (
                  <PromoteButton
                    {...promote}
                    org={org}
                    policy={policy}
                    groups={groups}
                    revision={revision}
                    label="Promote this revision"
                    ariaLabel={`Promote this revision from ${group}`}
                    className="mt-auto"
                  />
                )
              )}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
