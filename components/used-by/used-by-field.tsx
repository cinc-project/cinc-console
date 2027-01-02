import Link from "next/link";
import { Field } from "@/components/details/primitives";
import { count } from "@/lib/wording";
import type { EnvironmentUsage, RoleUsage } from "@/lib/cinc/used-by";
import { nodesHref, roleHref } from "./in-use";

const MAX_NAMES = 5;
const link = "text-link hover:underline";

function Small({ children }: { children: React.ReactNode }) {
  return <span className="block text-xs text-muted">{children}</span>;
}

/** The "Used by" line of a role's overview. */
export function RoleUsedBy({ org, role, usage }: { org: string; role: string; usage: RoleUsage }) {
  const { nodes, roles } = usage;
  const shown = (roles ?? []).slice(0, MAX_NAMES);
  const more = (roles?.length ?? 0) - shown.length;
  const unread = [nodes === null && "nodes", roles === null && "roles"].filter(Boolean);
  return (
    <Field label="Used by">
      {nodes !== null && nodes.total > 0 && (
        <Link href={nodesHref(org, "role", role)} className={link}>
          {count(nodes.total, "node")}
        </Link>
      )}
      {nodes !== null && nodes.total > 0 && shown.length > 0 && " and "}
      {shown.length > 0 && (
        <>
          the role{shown.length + more > 1 && "s"}{" "}
          {shown.map((r, i) => (
            <span key={r}>
              {i > 0 && (i === shown.length - 1 && more === 0 ? " and " : ", ")}
              <Link href={roleHref(org, r)} className={`font-mono ${link}`}>
                {r}
              </Link>
            </span>
          ))}
          {more > 0 && ` and ${more} more`}
        </>
      )}
      {!nodes?.total && shown.length === 0 && unread.length === 0 && (
        <span className="text-muted">No nodes or roles</span>
      )}
      {nodes !== null && nodes.total > 0 && (
        <Small>
          Nodes by environment:{" "}
          {nodes.environments
            .slice(0, MAX_NAMES)
            .map((e) => `${e.name} ${e.count}`)
            .join(", ")}
          {nodes.environments.length > MAX_NAMES &&
            `, and ${nodes.environments.length - MAX_NAMES} more`}
        </Small>
      )}
      {unread.length > 0 && <Small>The {unread.join(" and ")} that use it couldn&apos;t be read.</Small>}
    </Field>
  );
}

/** The "Used by" line of an environment's overview. */
export function EnvironmentUsedBy({
  org,
  environment,
  usage,
}: {
  org: string;
  environment: string;
  usage: EnvironmentUsage | null;
}) {
  return (
    <Field label="Used by">
      {usage === null ? (
        <span className="text-muted">The nodes in it couldn&apos;t be read</span>
      ) : usage.total === 0 ? (
        <span className="text-muted">No nodes</span>
      ) : (
        <>
          <Link href={nodesHref(org, "environment", environment)} className={link}>
            {count(usage.total, "node")}
          </Link>
          {usage.withPolicy > 0 && (
            <Small>
              {usage.withPolicy} of them {usage.withPolicy === 1 ? "uses" : "use"} a policy, so the
              version constraints here don&apos;t apply to {usage.withPolicy === 1 ? "it" : "them"}
            </Small>
          )}
        </>
      )}
    </Field>
  );
}
