import { Badge } from "@/components/details/primitives";
import { listPolicyGroups } from "@/lib/cinc/policy-groups";
import { nodesByPolicy } from "@/lib/cinc/list-details";
import { cellsFrom } from "@/lib/table-cells";
import { orgTitle } from "@/lib/page-title";
import { currentUser } from "@/lib/guard";
import { policies } from "@/lib/cinc/readonly";
import { safeGet, explainRead } from "@/lib/cinc/safe-get";
import { ResourceTable } from "@/components/resource-table";
import { EmptyState } from "@/components/empty-state";
import { CommandSnippet } from "@/components/command-snippet";
import { PoliciesIllustration } from "@/components/illustrations";

export const generateMetadata = orgTitle("Policies");

export default async function PoliciesPage({
  params,
}: {
  params: Promise<{ org: string }>;
}) {
  const { org } = await params;
  const user = await currentUser();
  const res = await safeGet(() => policies.list(user, org));
  if ("error" in res) {
    return <p className="text-sm text-danger">{explainRead(res.error)}</p>;
  }
  const [groups, nodes] = await Promise.all([
    safeGet(() => listPolicyGroups(user, org)),
    nodesByPolicy(user, org),
  ]);
  const names = Object.keys(res.data);
  return (
    <ResourceTable
      kind="policies"
      description="A run list and its exact cookbook versions, locked together."
      columns={[
        ...("data" in groups
          ? [
              {
                label: "Pinned in",
                cells: cellsFrom(names, (n) => {
                  const pinned = groups.data.filter((g) => g.policies.some((p) => p.policy === n));
                  return (
                    pinned.length > 0 && (
                      <span className="flex flex-wrap gap-1">
                        {pinned.map((g) => (
                          <Badge key={g.name}>{g.name}</Badge>
                        ))}
                      </span>
                    )
                  );
                }),
              },
            ]
          : []),
        ...(nodes
          ? [
              {
                label: "Nodes",
                className: "w-28 tabular-nums",
                cells: cellsFrom(names, (n) => nodes.get(n) ?? 0),
              },
            ]
          : []),
      ]}
      title="Policies"
      names={Object.keys(res.data)}
      basePath={`/orgs/${encodeURIComponent(org)}/policies`}
      empty={
        <EmptyState
          illustration={<PoliciesIllustration />}
          title="No policies yet"
          actions={
            <CommandSnippet
              commands={{
                cinc: ["cinc policy install", "cinc policy push GROUP"],
                knife: ["chef install", "chef push GROUP"],
              }}
              notes={{
                knife:
                  "knife has no Policyfile commands; these come with your workstation's Policyfile tooling.",
              }}
            />
          }
        >
          A Policyfile locks a node&apos;s run list and every cookbook version
          together. Push it from your workstation to a policy group.
        </EmptyState>
      }
    />
  );
}
