import "server-only";
import { cincRequest } from "./client";
import { isCincError } from "./errors";
import { cincPath } from "./path";
import { getPolicyRevision } from "./policies";
import { getPolicyGroup, listPolicyGroupNodes, parsePolicyGroup } from "./policy-groups";
import { compareLocks, parsePolicyLock, summarizeComparison } from "./policy-lock";
import { rolloutOf } from "./rollout";

/** The revision of `policy` that `group` pins now, or null if it pins none. */
async function currentPin(
  user: string,
  org: string,
  group: string,
  policy: string,
): Promise<string | null> {
  const body = parsePolicyGroup(group, await getPolicyGroup(user, org, group));
  return body.policies.find((p) => p.policy === policy)?.revision ?? null;
}

/** null instead of an error the server answered with: this part is optional. */
async function optional<T>(read: Promise<T>): Promise<T | null> {
  try {
    return await read;
  } catch (e) {
    if (isCincError(e)) return null;
    throw e;
  }
}

export type PromotionPreview = {
  /** What the group pins now; the promotion is only good against this. */
  pin: string | null;
  /** What changes, in a sentence; null when either lock couldn't be read. */
  summary: string | null;
  nodes: { total: number; behind: number } | null;
};

/** What promoting `revision` to `group` would do. Changes nothing. */
export async function previewPromotion(
  user: string,
  org: string,
  policy: string,
  group: string,
  revision: string,
  nowMs: number,
): Promise<PromotionPreview> {
  const pin = await currentPin(user, org, group, policy);
  const [from, to, nodes] = await Promise.all([
    pin === null ? null : optional(getPolicyRevision(user, org, policy, pin)),
    optional(getPolicyRevision(user, org, policy, revision)),
    optional(listPolicyGroupNodes(user, org, group)),
  ]);
  const rollout =
    nodes &&
    rolloutOf(
      nodes.filter((n) => n.policyName === policy),
      pin ?? "",
      null,
      nowMs,
    );
  return {
    pin,
    summary:
      from && to ? summarizeComparison(compareLocks(parsePolicyLock(from), parsePolicyLock(to))) : null,
    nodes: rollout && { total: rollout.total, behind: pin === null ? 0 : rollout.behindTotal },
  };
}

export type Promotion = { promoted: true } | { promoted: false; pin: string | null };

/**
 * Pin `revision` of `policy` in `group` (`PUT /policy_groups/GROUP/policies/POLICY`).
 *
 * The lock is read back from the server and sent as is; nothing the browser
 * says ends up in it. `expected` is the pin the user saw: if the group has
 * moved since, nothing is written. The API has no conditional write, so a
 * change that lands between this check and the PUT is still overwritten.
 */
export async function promotePolicy(
  user: string,
  org: string,
  policy: string,
  group: string,
  revision: string,
  expected: string | null,
): Promise<Promotion> {
  const pin = await currentPin(user, org, group, policy);
  if (pin !== expected) return { promoted: false, pin };
  const lock = await getPolicyRevision(user, org, policy, revision);
  await cincRequest({
    user,
    org,
    method: "PUT",
    path: cincPath`/policy_groups/${group}/policies/${policy}`,
    body: lock,
  });
  return { promoted: true };
}
