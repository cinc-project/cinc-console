import "server-only";
import { cincRequest } from "./client";
import { cincPath } from "./path";
import { makeResource } from "./resource";
import { safeGet } from "./safe-get";
import { partialSearch } from "./search";
import { compareVersions } from "./fleet";

export type RunListChoice = {
  entry: string;
  /** "Role · Reverse proxy" or "Recipe · nginx 12.4.1". */
  detail: string;
};

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Cookbook name → the newest version in an `/environments/E/cookbooks` body. */
function newest(data: unknown): Map<string, string> {
  const out = new Map<string, string>();
  if (!isRecord(data)) return out;
  for (const [name, body] of Object.entries(data)) {
    const versions = isRecord(body) && Array.isArray(body.versions) ? body.versions : [];
    for (const v of versions) {
      const version = isRecord(v) && typeof v.version === "string" ? v.version : null;
      const best = out.get(name);
      if (version && (!best || compareVersions(version, best) > 0)) out.set(name, version);
    }
  }
  return out;
}

async function recipes(user: string, org: string, environment: string): Promise<RunListChoice[]> {
  const [names, books] = await Promise.all([
    cincRequest<unknown>({
      user,
      org,
      method: "GET",
      path: cincPath`/environments/${environment}/recipes`,
    }),
    // Only for the version shown beside each recipe.
    safeGet(() =>
      cincRequest<unknown>({
        user,
        org,
        method: "GET",
        path: cincPath`/environments/${environment}/cookbooks`,
      }),
    ),
  ]);
  const versions = newest("data" in books ? books.data : null);
  return (Array.isArray(names) ? names : [])
    .filter((r): r is string => typeof r === "string" && r !== "")
    .map((recipe) => {
      const cookbook = recipe.split("::")[0];
      const version = versions.get(cookbook);
      return {
        entry: `recipe[${recipe}]`,
        detail: version ? `Recipe · ${cookbook} ${version}` : "Recipe",
      };
    });
}

async function roles(user: string, org: string): Promise<RunListChoice[]> {
  const [names, found] = await Promise.all([
    makeResource("roles").list(user, org),
    safeGet(() =>
      partialSearch<{ name?: unknown; description?: unknown }>(user, org, "role", {
        name: ["name"],
        description: ["description"],
      }),
    ),
  ]);
  const descriptions = new Map(
    ("data" in found ? found.data : []).map((r) => [r.name, r.description]),
  );
  return Object.keys(names)
    .sort((a, b) => a.localeCompare(b))
    .map((name) => {
      const description = descriptions.get(name);
      return {
        entry: `role[${name}]`,
        detail:
          typeof description === "string" && description ? `Role · ${description}` : "Role",
      };
    });
}

/**
 * What a run list can hold: the org's roles, then the recipes of the cookbook
 * versions `environment` allows. Either half is left out if the user can't
 * read it; any entry can still be typed.
 */
export async function runListChoices(
  user: string,
  org: string,
  environment: string,
): Promise<RunListChoice[]> {
  const [r, c] = await Promise.all([
    safeGet(() => roles(user, org)),
    safeGet(() => recipes(user, org, environment)),
  ]);
  return [...("data" in r ? r.data : []), ...("data" in c ? c.data : [])];
}
