import Link from "next/link";
import { Cell, DataTable } from "@/components/ui/data-table";
import { Section } from "@/components/ui/section";
import type { CookbookUsage, versionStanding } from "@/lib/cinc/used-by";
import { count, list } from "@/lib/wording";
import { needsText, nodesHref } from "./in-use";

const link = "text-link hover:underline";

/** How the version on screen stands with everything that constrains it. */
function standingText(
  version: string,
  { constrained, unsatisfied, satisfying }: ReturnType<typeof versionStanding>,
): string | undefined {
  if (constrained.cookbooks.length + constrained.environments.length === 0) return undefined;
  if (unsatisfied.cookbooks.length + unsatisfied.environments.length > 0)
    return `${version} doesn't satisfy ${list([...unsatisfied.cookbooks, ...unsatisfied.environments])}.`;
  return satisfying === 1
    ? `${version} is the only version that satisfies ${needsText(constrained)}.`
    : `${version} satisfies ${needsText(constrained)}. So ${satisfying === 2 ? "does" : "do"} ${count(satisfying - 1, "other version")}.`;
}

/** What needs this cookbook: other cookbooks, environments, and nodes that ran it. */
export function CookbookUsedBy({
  org,
  name,
  version,
  usage,
  standing,
}: {
  org: string;
  name: string;
  version: string;
  usage: CookbookUsage;
  standing: ReturnType<typeof versionStanding>;
}) {
  const { dependents, pins, nodes } = usage;
  const base = `/orgs/${encodeURIComponent(org)}`;
  const unread = [
    dependents === null && "cookbooks",
    pins === null && "environments",
    nodes === null && "nodes",
  ].filter((v): v is string => typeof v === "string");
  const empty = !dependents?.length && !pins?.length && !nodes;
  return (
    <>
      <Section title="Used by" description={standingText(version, standing)}>
        {empty ? (
          unread.length === 0 && (
            <p className="text-sm text-muted">
              No cookbook depends on it, no environment pins it, and no node used this version in its
              last run.
            </p>
          )
        ) : (
          <DataTable
            caption={`What uses ${name}`}
            columns={[
              { label: "Used by", className: "w-[26%]" },
              { label: "How", className: "w-[50%]" },
              { label: "Needs" },
            ]}
          >
            {dependents?.map((d) => (
              <tr key={`cookbook ${d.name}`}>
                <Cell header mono>
                  <Link href={`${base}/cookbooks/${encodeURIComponent(d.name)}`} className={link}>
                    {d.name}
                  </Link>
                </Cell>
                <Cell>
                  Depends on it, in{" "}
                  {d.of === 1
                    ? "its only version"
                    : d.versions === d.of
                      ? `all ${d.of} versions`
                      : `${d.versions} of ${d.of} versions`}
                </Cell>
                <Cell mono={d.constraint !== null}>
                  {d.constraint ?? <span className="text-muted">Older versions only</span>}
                </Cell>
              </tr>
            ))}
            {pins?.map((p) => (
              <tr key={`environment ${p.environment}`}>
                <Cell header mono>
                  <Link
                    href={`${base}/environments/${encodeURIComponent(p.environment)}`}
                    className={link}
                  >
                    {p.environment}
                  </Link>
                </Cell>
                <Cell>Environment pins it</Cell>
                <Cell mono>{p.constraint}</Cell>
              </tr>
            ))}
            {nodes ? (
              <tr>
                <Cell header>
                  <Link href={nodesHref(org, "cookbook", `${name} ${version}`)} className={link}>
                    {count(nodes, "node")}
                  </Link>
                </Cell>
                <Cell>Ran version {version} last</Cell>
                <Cell>
                  <span className="text-muted">Reported</span>
                </Cell>
              </tr>
            ) : null}
          </DataTable>
        )}
        {unread.length > 0 && (
          <p className="text-sm text-muted">The {list(unread)} that use it couldn&apos;t be read.</p>
        )}
      </Section>
      <p className="text-sm text-muted">
        Policies lock their own copy of each cookbook, so deleting this version doesn&apos;t affect
        them.
      </p>
    </>
  );
}
