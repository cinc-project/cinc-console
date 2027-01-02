"use server";

import { requireUser } from "@/lib/session";
import { listCookbooks } from "@/lib/cinc/cookbooks";
import { policies } from "@/lib/cinc/readonly";
import { listPolicyGroups } from "@/lib/cinc/policy-groups";
import { makeResource } from "@/lib/cinc/resource";
import { safeGet } from "@/lib/cinc/safe-get";
import { partialSearch } from "@/lib/cinc/search";

const MAX_CHOICES = 500;

/** Every distinct value of one node attribute across the fleet. */
async function inUse(
  user: string,
  org: string,
  keys: Record<string, string[]>,
  read: (row: Record<string, unknown>) => unknown,
): Promise<string[]> {
  const rows = await partialSearch<Record<string, unknown>>(user, org, "node", keys);
  return rows
    .flatMap((r) => {
      const v = read(r);
      return Array.isArray(v) ? v : [v];
    })
    .filter((v): v is string => typeof v === "string" && v !== "");
}

/**
 * Suggestions for a filter's value: what exists on the server, or what nodes
 * report. Empty when there are none or the user can't read them; any value can
 * be typed either way.
 */
export async function filterChoices(org: string, key: string): Promise<string[]> {
  const user = await requireUser();
  const res = await safeGet(async (): Promise<string[]> => {
    switch (key) {
      case "environment":
        return Object.keys(await makeResource("environments").list(user, org));
      case "role":
        return Object.keys(await makeResource("roles").list(user, org));
      case "policy":
        return Object.keys(await policies.list(user, org));
      case "policy_group":
        return (await listPolicyGroups(user, org)).map((g) => g.name);
      case "cookbook":
        return (await listCookbooks(user, org)).map((c) => c.name);
      case "tag":
        return inUse(user, org, { v: ["tags"] }, (r) => r.v);
      case "recipe":
        return inUse(user, org, { v: ["recipes"] }, (r) => r.v);
      case "client":
        return inUse(user, org, { v: ["chef_packages", "chef", "version"] }, (r) => r.v);
      case "platform":
        return inUse(user, org, { p: ["platform"], v: ["platform_version"] }, (r) =>
          typeof r.p === "string" && typeof r.v === "string" ? `${r.p} ${r.v}` : r.p,
        );
      default:
        return [];
    }
  });
  if ("error" in res) return [];
  return [...new Set(res.data)].sort((a, b) => a.localeCompare(b)).slice(0, MAX_CHOICES);
}
