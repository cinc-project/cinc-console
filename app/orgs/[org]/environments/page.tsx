import { GitCompare } from "lucide-react";
import { environmentSummaries, nodesByEnvironment } from "@/lib/cinc/list-details";
import { cellsFrom } from "@/lib/table-cells";
import { orgTitle } from "@/lib/page-title";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { buttonClass } from "@/components/ui/button";
import { currentUser } from "@/lib/guard";
import { makeResource } from "@/lib/cinc/resource";
import { safeGet, explainRead } from "@/lib/cinc/safe-get";
import { ResourceTable } from "@/components/resource-table";
import { EnvironmentsIllustration } from "@/components/illustrations";

const environments = makeResource("environments");

export const generateMetadata = orgTitle("Environments");

export default async function EnvironmentsPage({
  params,
}: {
  params: Promise<{ org: string }>;
}) {
  const { org } = await params;
  const user = await currentUser();
  const base = `/orgs/${encodeURIComponent(org)}/environments`;
  const res = await safeGet(() => environments.list(user, org));
  if ("error" in res) {
    return <p className="text-sm text-danger">{explainRead(res.error)}</p>;
  }
  const names = Object.keys(res.data);
  const [about, nodes] = await Promise.all([
    environmentSummaries(user, org),
    nodesByEnvironment(user, org),
  ]);
  return (
    <ResourceTable
      kind="environments"
      description="Stages your nodes run in, and the cookbook versions each one allows."
      createLabel="New environment"
      columns={[
        ...(about
          ? [
              { label: "Description", cells: cellsFrom(names, (n) => about.get(n)?.description) },
              {
                label: "Cookbook pins",
                className: "w-36 tabular-nums",
                cells: cellsFrom(names, (n) => about.get(n)?.pins || null),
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
      title="Environments"
      names={names}
      basePath={base}
      createHref={`${base}/new`}
      builtIn={["_default"]}
      actions={
        names.length > 1 && (
          <Link href={`${base}/compare`} className={buttonClass("secondary")}>
            <GitCompare aria-hidden="true" className="h-4 w-4" />
            Compare
          </Link>
        )
      }
      empty={
        <EmptyState
          illustration={<EnvironmentsIllustration />}
          title={
            names.length === 0 ? (
              "No environments yet"
            ) : (
              <>
                Just <code className="font-mono">_default</code> so far
              </>
            )
          }
          actions={
            <>
              <Link href={`${base}/new`} className={buttonClass()}>
                New environment
              </Link>
              {names.length > 0 && (
                <Link href={`${base}/_default`} className="text-sm text-link hover:underline">
                  View <span className="font-mono">_default</span>
                </Link>
              )}
            </>
          }
        >
          Environments pin cookbook versions and set attributes per stage, such
          as dev, staging and prod. Every node starts in{" "}
          <code className="font-mono">_default</code>.
        </EmptyState>
      }
    />
  );
}
