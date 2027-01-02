import "server-only";
import type { ClientKeptReason } from "@/lib/node-delete";
import { deleteClient } from "./clients";
import { isCincError } from "./errors";
import { clients } from "./readonly";

/**
 * Delete client `name` unless it's the org's validator, which this path never
 * removes (the UI doesn't offer it; this guards a hand-made request). A client
 * that is already gone counts as deleted.
 */
export async function deletePairedClient(
  user: string,
  org: string,
  name: string,
): Promise<ClientKeptReason | null> {
  try {
    const client = await clients.get(user, org, name);
    if (isValidator(client)) return "validator";
    await deleteClient(user, org, name);
    return null;
  } catch (e) {
    if (!isCincError(e)) throw e;
    if (e.notFound) return null;
    return e.forbidden ? "forbidden" : "error";
  }
}

function isValidator(client: unknown): boolean {
  return typeof client === "object" && client !== null && (client as { validator?: unknown }).validator === true;
}
