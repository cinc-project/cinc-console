"use server";

import { requireUser } from "@/lib/session";
import { deletePolicy, deletePolicyRevision } from "@/lib/cinc/policies";
import { previewPromotion, promotePolicy, type PromotionPreview } from "@/lib/cinc/promote";
import { nowMs } from "@/lib/cinc/client";
import { safeGet, type Fetched } from "@/lib/cinc/safe-get";
import { log } from "@/lib/log";
import { runAction, type ActionResult } from "@/lib/cinc/action";

export async function deletePolicyRevisionAction(
  org: string,
  name: string,
  revision: string,
): Promise<ActionResult> {
  const user = await requireUser();
  return runAction(() => deletePolicyRevision(user, org, name, revision), {
    revalidate: `/orgs/${encodeURIComponent(org)}/policies`,
  });
}

export async function deletePolicyAction(
  org: string,
  name: string,
): Promise<ActionResult> {
  const user = await requireUser();
  return runAction(() => deletePolicy(user, org, name), {
    revalidate: `/orgs/${encodeURIComponent(org)}/policies`,
  });
}

// The page binds (org, policy) to the two below. The rest comes from the
// browser with its type erased, so it's checked here; cincPath vets the names.

/** What promoting a revision to a group would change. A read. */
export async function previewPromotionAction(
  org: string,
  policy: string,
  group: string,
  revision: string,
): Promise<Fetched<PromotionPreview>> {
  const user = await requireUser();
  if (typeof group !== "string" || typeof revision !== "string") return { error: "invalid name" };
  return safeGet(() => previewPromotion(user, org, policy, group, revision, nowMs()));
}

/** `conflict`: the group no longer pins `expected`, so nothing was promoted. */
export type PromoteResult = ActionResult | { conflict: { pin: string | null } };

export async function promotePolicyAction(
  org: string,
  policy: string,
  group: string,
  revision: string,
  expected: string | null,
): Promise<PromoteResult> {
  const user = await requireUser();
  if (
    typeof group !== "string" ||
    typeof revision !== "string" ||
    (expected !== null && typeof expected !== "string")
  ) {
    return { error: "invalid name" };
  }
  let conflict: { pin: string | null } | null = null;
  const res = await runAction(
    async () => {
      const done = await promotePolicy(user, org, policy, group, revision, expected);
      if (done.promoted) {
        log.info("cinc.policy_promoted", {
          user,
          org,
          policy,
          group,
          from: expected ?? undefined,
          to: revision,
        });
      } else {
        conflict = { pin: done.pin };
      }
    },
    { revalidate: `/orgs/${encodeURIComponent(org)}` },
  );
  return conflict ? { conflict } : res;
}
