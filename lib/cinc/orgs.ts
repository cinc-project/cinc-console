import "server-only";
import { cincRequest } from "./client";
import { isCincError } from "./errors";
import { cincPath } from "./path";

export type Org = { name: string; full_name?: string };

type OrgEnvelope = { organization: { name: string; full_name?: string } };

/** The organizations a user belongs to (GET /users/<user>/organizations). */
export async function listUserOrgs(user: string): Promise<Org[]> {
  const raw = await cincRequest<OrgEnvelope[]>({
    user,
    method: "GET",
    path: cincPath`/users/${user}/organizations`,
  });
  return raw.map((o) => ({
    name: o.organization.name,
    full_name: o.organization.full_name,
  }));
}

const CREATE_ACCESS_TTL_MS = 5 * 60_000;
const createAccess = new Map<string, { allowed: boolean; until: number }>();

/**
 * Whether to offer creating an organization. The server lets the same people
 * list every organization as create one, so that's the question asked; the
 * answer is kept for a few minutes because every page's organization menu needs
 * it. Only a hint: the server decides again when one is created.
 */
export async function canCreateOrgs(user: string): Promise<boolean> {
  const now = Date.now();
  const known = createAccess.get(user);
  if (known && known.until > now) return known.allowed;
  let allowed: boolean;
  try {
    await cincRequest<unknown>({
      user,
      method: "GET",
      path: cincPath`/organizations`,
      expectForbidden: true,
    });
    allowed = true;
  } catch (e) {
    // Only a refusal is an answer worth keeping.
    if (!isCincError(e) || !e.forbidden) return false;
    allowed = false;
  }
  for (const [name, entry] of createAccess) if (entry.until <= now) createAccess.delete(name);
  createAccess.set(user, { allowed, until: now + CREATE_ACCESS_TTL_MS });
  return allowed;
}

/** What the server returns once for a new organization: its validator's key. */
export type NewOrg = { validator: string; privateKey: string };

export async function createOrg(user: string, name: string, fullName: string): Promise<NewOrg> {
  const body = await cincRequest<{ clientname?: string; private_key?: string }>({
    user,
    method: "POST",
    path: cincPath`/organizations`,
    body: { name, full_name: fullName },
  });
  return {
    validator: body.clientname ?? `${name}-validator`,
    privateKey: body.private_key ?? "",
  };
}
