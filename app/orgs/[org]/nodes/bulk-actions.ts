"use server";

import { requireUser } from "@/lib/session";
import { bulkNodes, parseNames, parseOperation } from "@/lib/cinc/bulk-nodes";
import { clients } from "@/lib/cinc/readonly";
import { safeGet } from "@/lib/cinc/safe-get";
import type { BulkOperation, BulkResult } from "@/lib/bulk-nodes";

/**
 * Change one batch of nodes. The page refreshes itself once after the last
 * batch; revalidating here would rerun the search for each one.
 */
export async function bulkNodesAction(
  org: string,
  names: string[],
  op: BulkOperation,
): Promise<{ results: BulkResult[] } | { error: string }> {
  const user = await requireUser();
  const [batch, operation] = [parseNames(names), parseOperation(op)];
  if (!batch || !operation) return { error: "invalid request" };
  return { results: await bulkNodes(user, org, batch, operation) };
}

/**
 * Every client's name, so the delete dialog can say how many of the nodes have
 * one; null when the user can't list clients.
 */
export async function clientNamesAction(org: string): Promise<string[] | null> {
  const user = await requireUser();
  const res = await safeGet(() => clients.list(user, org));
  return "data" in res ? Object.keys(res.data) : null;
}
