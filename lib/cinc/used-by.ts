import "server-only";
import { satisfies } from "@/lib/version-constraint";
import { buildQuery } from "@/lib/node-query";
import { cincRequest } from "./client";
import { compareVersions } from "./fleet";
import { cincPath } from "./path";
import { safeGet } from "./safe-get";
import { partialSearch, searchTotal } from "./search";

// What depends on an object. Each part is null when the user can't read it, and
// every count covers only what the server lets them see.

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function text(v: unknown): string | null {
  return typeof v === "string" && v !== "" ? v : null;
}

async function orNull<T>(read: () => Promise<T>): Promise<T | null> {
  const res = await safeGet(read);
  return "data" in res ? res.data : null;
}

export type NodesByEnvironment = {
  total: number;
  /** Most nodes first. */
  environments: { name: string; count: number }[];
};

export type RoleUsage = {
  /** Nodes that run the role, directly or through another one. */
  nodes: NodesByEnvironment | null;
  /** Roles whose own run lists include it. */
  roles: string[] | null;
};

export async function roleUsage(user: string, org: string, role: string): Promise<RoleUsage> {
  const entry = `role[${role}]`;
  const lists = (v: unknown) => Array.isArray(v) && v.includes(entry);
  const [nodes, roles] = await Promise.all([
    orNull(() =>
      partialSearch<{ env?: unknown }>(
        user,
        org,
        "node",
        { env: ["chef_environment"] },
        // The Nodes page's own filter, so its link shows the same nodes.
        buildQuery("", [{ key: "role", value: role }]),
      ),
    ),
    orNull(() =>
      partialSearch<Record<string, unknown>>(user, org, "role", {
        name: ["name"],
        run_list: ["run_list"],
        env_run_lists: ["env_run_lists"],
      }),
    ),
  ]);
  const counts = new Map<string, number>();
  for (const n of nodes ?? []) {
    const env = text(n.env) ?? "_default";
    counts.set(env, (counts.get(env) ?? 0) + 1);
  }
  return {
    nodes: nodes && {
      total: nodes.length,
      environments: [...counts]
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    },
    roles:
      roles &&
      roles
        .filter(
          (r) =>
            lists(r.run_list) ||
            (isRecord(r.env_run_lists) && Object.values(r.env_run_lists).some(lists)),
        )
        .map((r) => text(r.name))
        .filter((n): n is string => n !== null && n !== role)
        .sort((a, b) => a.localeCompare(b)),
  };
}

export type EnvironmentUsage = { total: number; withPolicy: number };

export async function environmentUsage(
  user: string,
  org: string,
  environment: string,
): Promise<EnvironmentUsage | null> {
  const query = buildQuery("", [{ key: "environment", value: environment }]);
  return orNull(async () => {
    const [total, withPolicy] = await Promise.all([
      searchTotal(user, org, "node", query),
      searchTotal(user, org, "node", `${query} AND policy_name:*`),
    ]);
    return { total, withPolicy };
  });
}

export type CookbookDependent = {
  name: string;
  /** How many of its versions depend on this cookbook, out of how many. */
  versions: number;
  of: number;
  /** What its newest version needs; null when that one no longer depends on it. */
  constraint: string | null;
};

/** Cookbooks that depend on `name`, from a `/universe` body. */
export function dependentsOf(universe: unknown, name: string): CookbookDependent[] {
  if (!isRecord(universe)) return [];
  return Object.entries(universe)
    .filter(([cookbook]) => cookbook !== name)
    .flatMap(([cookbook, body]) => {
      const versions = Object.entries(isRecord(body) ? body : {})
        .sort(([a], [b]) => compareVersions(b, a))
        .map(([, v]) =>
          isRecord(v) && isRecord(v.dependencies) && Object.hasOwn(v.dependencies, name)
            ? (text(v.dependencies[name]) ?? ">= 0.0.0")
            : null,
        );
      const count = versions.filter((c) => c !== null).length;
      return count
        ? [{ name: cookbook, versions: count, of: versions.length, constraint: versions[0] }]
        : [];
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export type CookbookUsage = {
  dependents: CookbookDependent[] | null;
  /** Environments that pin it. */
  pins: { environment: string; constraint: string }[] | null;
  /** Nodes whose last run used this version. */
  nodes: number | null;
};

/** The node search that finds what ran one cookbook version. */
export const cookbookFilter = (name: string, version: string) =>
  ({ key: "cookbook", value: `${name} ${version}` }) as const;

export async function cookbookUsage(
  user: string,
  org: string,
  name: string,
  version: string,
): Promise<CookbookUsage> {
  const [universe, pins, nodes] = await Promise.all([
    orNull(() =>
      cincRequest<unknown>({ user, org, method: "GET", path: cincPath`/universe` }),
    ),
    orNull(() =>
      partialSearch<{ name?: unknown; pins?: unknown }>(user, org, "environment", {
        name: ["name"],
        pins: ["cookbook_versions"],
      }),
    ),
    orNull(() => searchTotal(user, org, "node", buildQuery("", [cookbookFilter(name, version)]))),
  ]);
  return {
    dependents: universe === null ? null : dependentsOf(universe, name),
    pins:
      pins &&
      pins
        .flatMap((e) => {
          const environment = text(e.name);
          const constraint =
            isRecord(e.pins) && Object.hasOwn(e.pins, name) ? text(e.pins[name]) : null;
          return environment && constraint ? [{ environment, constraint }] : [];
        })
        .sort((a, b) => a.environment.localeCompare(b.environment)),
    nodes,
  };
}

/** What needs a version, by name: cookbooks, then environments. */
export type Needs = { cookbooks: string[]; environments: string[] };

/**
 * How one version stands with everything that constrains the cookbook: whether
 * it satisfies them, and what would be left with no version at all without it.
 */
export function versionStanding(
  version: string,
  versions: string[],
  usage: Pick<CookbookUsage, "dependents" | "pins">,
): { constrained: Needs; unsatisfied: Needs; stranded: Needs; satisfying: number } {
  const needs = [
    ...(usage.dependents ?? []).flatMap((d) =>
      d.constraint ? [{ kind: "cookbooks" as const, name: d.name, constraint: d.constraint }] : [],
    ),
    ...(usage.pins ?? []).map((p) => ({
      kind: "environments" as const,
      name: p.environment,
      constraint: p.constraint,
    })),
  ];
  const pick = (keep: (constraint: string) => boolean): Needs => {
    const kept = needs.filter((n) => keep(n.constraint));
    return {
      cookbooks: kept.filter((n) => n.kind === "cookbooks").map((n) => n.name),
      environments: kept.filter((n) => n.kind === "environments").map((n) => n.name),
    };
  };
  return {
    constrained: pick(() => true),
    unsatisfied: pick((c) => !satisfies(version, c)),
    stranded: pick(
      (c) => satisfies(version, c) && !versions.some((v) => v !== version && satisfies(v, c)),
    ),
    satisfying: versions.filter((v) => needs.every((n) => satisfies(v, n.constraint))).length,
  };
}
