import { count, list, namesOrCount } from "@/lib/wording";
import type {
  CookbookUsage,
  EnvironmentUsage,
  Needs,
  RoleUsage,
  versionStanding,
} from "@/lib/cinc/used-by";

/** What a delete dialog warns about when something still uses the object. */
export type InUse = {
  title: string;
  detail: string;
  links: { label: string; href: string }[];
};

const orgPath = (org: string) => `/orgs/${encodeURIComponent(org)}`;

/** The Nodes page with one filter on. */
export function nodesHref(org: string, key: string, value: string): string {
  return `${orgPath(org)}/nodes?${new URLSearchParams({ f: `${key}:${value}` })}`;
}

export function roleHref(org: string, role: string): string {
  return `${orgPath(org)}/roles/${encodeURIComponent(role)}`;
}

/** "the role app-server", "the roles a and b", "5 roles". */
export function rolesText(roles: string[]): string {
  return roles.length > 3
    ? count(roles.length, "role")
    : `the role${roles.length === 1 ? "" : "s"} ${list(roles)}`;
}

/** "nginx", "nginx and both environments", "2 cookbooks and the environment ci". */
export function needsText({ cookbooks, environments }: Needs): string {
  const envs =
    environments.length === 0
      ? []
      : environments.length === 1
        ? [`the environment ${environments[0]}`]
        : environments.length === 2
          ? ["both environments"]
          : [`all ${environments.length} environments`];
  return list([...(cookbooks.length ? [namesOrCount(cookbooks, "cookbook", 2)] : []), ...envs]);
}

export function roleInUse(org: string, role: string, usage: RoleUsage): InUse | undefined {
  const nodes = usage.nodes?.total ?? 0;
  const roles = usage.roles ?? [];
  if (nodes === 0 && roles.length === 0) return undefined;
  const who = [...(nodes ? [count(nodes, "node")] : []), ...(roles.length ? [rolesText(roles)] : [])];
  const one = nodes + roles.length === 1;
  return {
    title: `${role} is still in use`,
    detail: `${list(who).replace(/^the /, "The ")} ${one ? "uses" : "use"} it. Client runs ${
      nodes ? `on ${nodes === 1 ? "that node" : "those nodes"}` : "that include it"
    } will fail until you remove it from ${one ? "its run list" : "their run lists"}.`,
    links: [
      ...(nodes
        ? [{ label: `See the ${nodes === 1 ? "node" : `${nodes} nodes`}`, href: nodesHref(org, "role", role) }]
        : []),
      ...roles.slice(0, 3).map((r) => ({ label: `Open ${r}`, href: roleHref(org, r) })),
    ],
  };
}

export function environmentInUse(
  org: string,
  environment: string,
  usage: EnvironmentUsage | null,
): InUse | undefined {
  if (!usage || usage.total === 0) return undefined;
  const affected = usage.total - usage.withPolicy;
  return {
    title: `${environment} is still in use`,
    detail: `${count(usage.total, "node")} ${usage.total === 1 ? "is" : "are"} in it. ${
      affected === 0
        ? "They all use a policy, so their client runs don't depend on it."
        : `Client runs on ${
            affected === usage.total ? (affected === 1 ? "it" : "them") : `the ${affected} without a policy`
          } will fail until you move ${affected === 1 ? "it" : "them"} to another environment.`
    }`,
    links: [
      {
        label: `See the ${usage.total === 1 ? "node" : `${usage.total} nodes`}`,
        href: nodesHref(org, "environment", environment),
      },
    ],
  };
}

/** For deleting one version: who would be left without any they can use. */
export function cookbookVersionInUse(
  org: string,
  name: string,
  version: string,
  usage: CookbookUsage,
  { stranded }: ReturnType<typeof versionStanding>,
): InUse | undefined {
  const needed = stranded.cookbooks.length + stranded.environments.length > 0;
  const nodes = usage.nodes ?? 0;
  if (!needed && nodes === 0) return undefined;
  return {
    title: `${name} ${version} is still in use`,
    detail: [
      needed && `It's the only version that satisfies ${needsText(stranded)}.`,
      nodes > 0 && `${count(nodes, "node")} used it in ${nodes === 1 ? "its" : "their"} last run.`,
    ]
      .filter(Boolean)
      .join(" "),
    links: nodes
      ? [
          {
            label: `See the ${nodes === 1 ? "node" : `${nodes} nodes`}`,
            href: nodesHref(org, "cookbook", `${name} ${version}`),
          },
        ]
      : [],
  };
}

/** For deleting the whole cookbook. */
export function cookbookInUse(
  org: string,
  name: string,
  usage: CookbookUsage,
  { constrained }: ReturnType<typeof versionStanding>,
): InUse | undefined {
  if (constrained.cookbooks.length + constrained.environments.length === 0) return undefined;
  const text = needsText(constrained);
  const one = constrained.cookbooks.length + constrained.environments.length === 1;
  return {
    title: `${name} is still in use`,
    detail: `${text[0].toUpperCase()}${text.slice(1)} ${one ? "needs" : "need"} it.`,
    links: constrained.cookbooks.slice(0, 3).map((c) => ({
      label: `Open ${c}`,
      href: `${orgPath(org)}/cookbooks/${encodeURIComponent(c)}`,
    })),
  };
}
