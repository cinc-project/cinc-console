"use server";

import { requireUser } from "@/lib/session";
import { saveEdit } from "@/lib/cinc/save-edit";
import { makeResource } from "@/lib/cinc/resource";
import { runAction, parseJsonObject, type ActionResult } from "@/lib/cinc/action";
import { isEnvironmentName } from "@/lib/cinc/bulk-nodes";
import { deletePairedClient } from "@/lib/cinc/paired-client";
import { revalidatePath } from "next/cache";
import { clientKeptMessage, type ClientKeptReason } from "@/lib/node-delete";

const nodes = makeResource("nodes");

export async function saveNode(
  org: string,
  name: string,
  json: string,
  loadedJson: string,
): Promise<ActionResult> {
  const user = await requireUser();
  return saveEdit(json, loadedJson, {
    read: () => nodes.get(user, org, name),
    write: (value) => nodes.update(user, org, name, value),
    revalidate: `/orgs/${encodeURIComponent(org)}/nodes`,
  });
}

export async function createNode(
  org: string,
  name: string,
  json: string,
): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = parseJsonObject(json);
  if (!parsed.ok) return { error: "invalid JSON" };
  return runAction(() => nodes.create(user, org, { ...parsed.value, name }), {
    revalidate: `/orgs/${encodeURIComponent(org)}/nodes`,
  });
}

/** The node is gone but its client isn't; `clientKept` says why. */
export type DeleteNodeResult =
  | ActionResult
  | { error: string; clientKept: ClientKeptReason };

/**
 * Delete a node and, when `alsoDeleteClient` is exactly `true`, then the API
 * client of the same name, whose key would otherwise still authenticate. The
 * flag arrives from the browser, so anything but `true` means node only.
 */
export async function deleteNode(
  org: string,
  name: string,
  alsoDeleteClient?: unknown,
): Promise<DeleteNodeResult> {
  const user = await requireUser();
  const res = await runAction(() => nodes.remove(user, org, name), {
    revalidate: `/orgs/${encodeURIComponent(org)}/nodes`,
  });
  if (!("ok" in res) || alsoDeleteClient !== true) return res;
  const kept = await deletePairedClient(user, org, name);
  revalidatePath(`/orgs/${encodeURIComponent(org)}/clients`, "layout");
  return kept ? { error: clientKeptMessage(name, kept), clientKept: kept } : res;
}

/**
 * Move a node to another environment. Re-reads the node and changes only
 * `chef_environment`, so a stale page can't clobber attributes saved since it
 * loaded. `environment` arrives from the client, so it's validated here.
 */
export async function setNodeEnvironment(
  org: string,
  name: string,
  environment: unknown,
): Promise<ActionResult> {
  const user = await requireUser();
  if (!isEnvironmentName(environment)) {
    return { error: "invalid environment" };
  }
  return runAction(
    async () => {
      const node = await nodes.get(user, org, name);
      await nodes.update(user, org, name, { ...node, chef_environment: environment });
    },
    { revalidate: `/orgs/${encodeURIComponent(org)}/nodes` },
  );
}
