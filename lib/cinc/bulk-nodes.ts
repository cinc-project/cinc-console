import "server-only";
import { BULK_BATCH, tagError, type BulkOperation, type BulkResult } from "@/lib/bulk-nodes";
import { isCincError } from "./errors";
import { nameError } from "./names";
import { deletePairedClient } from "./paired-client";
import { isUnsafePathError } from "./path";
import { makeResource } from "./resource";

const nodes = makeResource("nodes");

/** Requests in flight for one person's job; the server has other work. */
const AT_ONCE = 5;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** `_default` can't be created, but a node can be moved to it. */
export function isEnvironmentName(v: unknown): v is string {
  return typeof v === "string" && v !== "" && (v === "_default" || nameError("environment", v) === null);
}

/** An operation from the browser, rebuilt from the fields it may have, or null. */
export function parseOperation(v: unknown): BulkOperation | null {
  if (!isRecord(v)) return null;
  switch (v.kind) {
    case "delete":
      return { kind: "delete", alsoClients: v.alsoClients === true };
    case "add-tag":
    case "remove-tag":
      return typeof v.tag === "string" && tagError(v.tag) === null
        ? { kind: v.kind, tag: v.tag.trim() }
        : null;
    case "move":
      return isEnvironmentName(v.environment)
        ? { kind: "move", environment: v.environment }
        : null;
    default:
      return null;
  }
}

/** Node names from the browser, without repeats, or null if it isn't one batch. */
export function parseNames(v: unknown): string[] | null {
  if (!Array.isArray(v) || v.length === 0 || v.length > BULK_BATCH) return null;
  return v.every((n): n is string => typeof n === "string") ? [...new Set(v)] : null;
}

type Outcome = BulkResult extends infer R ? (R extends BulkResult ? Omit<R, "name"> : never) : never;

/**
 * Change one node. It's read again right before it's saved and only the one
 * field is touched, so attributes saved since the page loaded survive. A run
 * that saves the node between the read and the write is still overwritten: the
 * API has no conditional write.
 */
async function apply(
  user: string,
  org: string,
  name: string,
  op: BulkOperation,
): Promise<Outcome> {
  if (op.kind === "delete") {
    try {
      await nodes.remove(user, org, name);
    } catch (e) {
      // Already gone, which is what was asked; its client may not be.
      if (!isCincError(e) || !e.notFound) throw e;
    }
    const kept = op.alsoClients ? await deletePairedClient(user, org, name) : null;
    return kept ? { clientKept: kept } : { done: true };
  }
  const node = await nodes.get(user, org, name);
  if (op.kind === "move") {
    if (node.policy_name) return { skipped: "policy" };
    if (node.chef_environment === op.environment) return { unchanged: true };
    await nodes.update(user, org, name, { ...node, chef_environment: op.environment });
    return { done: true };
  }
  const normal = isRecord(node.normal) ? node.normal : {};
  const tags = Array.isArray(normal.tags) ? normal.tags : [];
  const add = op.kind === "add-tag";
  if (tags.includes(op.tag) === add) return { unchanged: true };
  await nodes.update(user, org, name, {
    ...node,
    normal: { ...normal, tags: add ? [...tags, op.tag] : tags.filter((t) => t !== op.tag) },
  });
  return { done: true };
}

/** Apply `op` to each node. One that fails doesn't stop the rest. */
export async function bulkNodes(
  user: string,
  org: string,
  names: string[],
  op: BulkOperation,
): Promise<BulkResult[]> {
  const results: BulkResult[] = [];
  const queue = names.entries();
  async function worker() {
    for (const [i, name] of queue) {
      try {
        results[i] = { name, ...(await apply(user, org, name, op)) };
      } catch (e) {
        if (isCincError(e)) {
          results[i] = {
            name,
            error: e.forbidden ? "forbidden" : e.notFound ? "not found" : `server error (${e.status})`,
          };
        } else if (isUnsafePathError(e)) results[i] = { name, error: "invalid name" };
        else throw e;
      }
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  return results;
}
