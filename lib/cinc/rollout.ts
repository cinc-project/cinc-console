// Pure rollout logic: which nodes finished a run with a group's pinned policy
// revision, and why the others haven't.

import { contactOf, nodeActivity, type NodeActivity, type SigningActivity } from "./activity";

/** A policy node, reduced to what a rollout needs. */
export type PolicyNode = {
  name: string;
  policyName: string | null;
  policyGroup: string | null;
  /** The revision its last successful run used; null if it never finished one. */
  revision: string | null;
  /** ohai_time in unix seconds, or null if it never checked in. */
  ohaiTime: number | null;
};

/** "on" the pin, or the reason it isn't. */
export type RolloutState = "on" | "waiting" | Exclude<NodeActivity, "ok">;

export type RolloutRow = {
  name: string;
  revision: string | null;
  ohaiTime: number | null;
  /** Unix ms of its client's last signed request; null if none was seen. */
  lastContact: number | null;
  state: RolloutState;
};

export type Rollout = {
  total: number;
  on: number;
  /** Last ran some other revision. */
  other: number;
  /** Never finished a run with a policy. */
  none: number;
  /** Nodes not on the pin, by reason. */
  behind: Record<Exclude<RolloutState, "on">, number>;
  behindTotal: number;
  /** Everything, with the nodes that are behind first. */
  rows: RolloutRow[];
  /** Whether contact times are known at all. */
  hasContact: boolean;
};

const ORDER: RolloutState[] = ["waiting", "failing", "offline", "missing", "on"];

/** The rollout of `pinned` to the nodes of one policy in one group. */
export function rolloutOf(
  nodes: PolicyNode[],
  pinned: string,
  signing: SigningActivity | null,
  nowMs: number,
): Rollout {
  const behind = { waiting: 0, failing: 0, offline: 0, missing: 0 };
  let on = 0;
  let none = 0;
  const rows = nodes.map((n): RolloutRow => {
    let state: RolloutState = "on";
    if (n.revision === pinned) {
      on++;
    } else {
      const activity = nodeActivity(n, signing, nowMs);
      state = activity === "ok" ? "waiting" : activity;
      behind[state]++;
      if (n.revision === null) none++;
    }
    return {
      name: n.name,
      revision: n.revision,
      ohaiTime: n.ohaiTime,
      lastContact: contactOf(signing, n.name)?.lastSigned ?? null,
      state,
    };
  });
  rows.sort(
    (a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || a.name.localeCompare(b.name),
  );
  const behindTotal = nodes.length - on;
  return {
    total: nodes.length,
    on,
    other: behindTotal - none,
    none,
    behind,
    behindTotal,
    rows,
    hasContact: signing !== null,
  };
}

/** How many nodes last ran each revision. */
export function revisionUse(nodes: PolicyNode[]): Map<string, number> {
  const use = new Map<string, number>();
  for (const n of nodes) {
    if (n.revision !== null) use.set(n.revision, (use.get(n.revision) ?? 0) + 1);
  }
  return use;
}

/**
 * Revisions in a useful order. The server keeps no push dates and a revision id
 * is a hash, so: pinned first (in the most groups), then those most nodes last
 * ran, then the rest.
 */
export function orderRevisions(
  revisions: string[],
  pinnedIn: Map<string, string[]>,
  use: Map<string, number>,
): string[] {
  const pinned = (r: string) => pinnedIn.get(r)?.length ?? 0;
  return [...revisions].sort(
    (a, b) =>
      pinned(b) - pinned(a) || (use.get(b) ?? 0) - (use.get(a) ?? 0) || a.localeCompare(b),
  );
}
