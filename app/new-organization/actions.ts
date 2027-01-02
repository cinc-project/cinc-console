"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { isCincError } from "@/lib/cinc/errors";
import { createOrg, listUserOrgs } from "@/lib/cinc/orgs";
import { safeGet } from "@/lib/cinc/safe-get";
import { orgFullNameError, orgNameError } from "@/lib/org-name";

export type CreatedOrg = {
  name: string;
  validator: string;
  privateKey: string;
  /** Whether the creator can open it; null when that couldn't be read. */
  member: boolean | null;
};

export async function createOrganization(
  name: string,
  fullName: string,
): Promise<CreatedOrg | { error: string }> {
  const user = await requireUser();
  if (typeof name !== "string" || typeof fullName !== "string") return { error: "invalid request" };
  const invalid = orgFullNameError(fullName) ?? orgNameError(name);
  if (invalid) return { error: invalid };
  try {
    const created = await createOrg(user, name, fullName);
    const orgs = await safeGet(() => listUserOrgs(user));
    revalidatePath("/orgs", "layout");
    return {
      name,
      ...created,
      // Some servers add whoever created it as an admin; others add nobody.
      member: "data" in orgs ? orgs.data.some((o) => o.name === name) : null,
    };
  } catch (e) {
    if (!isCincError(e)) throw e;
    if (e.forbidden) return { error: "forbidden" };
    if (e.status === 409) return { error: "conflict" };
    return { error: `server error (${e.status})` };
  }
}
