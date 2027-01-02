import { roleSummaries } from "@/lib/cinc/list-details";
import { cellsFrom } from "@/lib/table-cells";
import { orgTitle } from "@/lib/page-title";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { buttonClass } from "@/components/ui/button";
import { currentUser } from "@/lib/guard";
import { makeResource } from "@/lib/cinc/resource";
import { safeGet, explainRead } from "@/lib/cinc/safe-get";
import { ResourceTable } from "@/components/resource-table";
import { RolesIllustration } from "@/components/illustrations";

const roles = makeResource("roles");

export const generateMetadata = orgTitle("Roles");

export default async function RolesPage({
  params,
}: {
  params: Promise<{ org: string }>;
}) {
  const { org } = await params;
  const user = await currentUser();
  const base = `/orgs/${encodeURIComponent(org)}/roles`;
  const res = await safeGet(() => roles.list(user, org));
  if ("error" in res) {
    return <p className="text-sm text-danger">{explainRead(res.error)}</p>;
  }
  const names = Object.keys(res.data);
  const about = await roleSummaries(user, org);
  return (
    <ResourceTable
      kind="roles"
      description="Reusable run lists and attributes you give to nodes."
      createLabel="New role"
      columns={
        about
          ? [
              { label: "Description", cells: cellsFrom(names, (n) => about.get(n)?.description) },
              {
                label: "Run list",
                className: "w-40 whitespace-nowrap",
                cells: cellsFrom(names, (n) => {
                  const entries = about.get(n)?.entries;
                  return entries === undefined ? null : `${entries} ${entries === 1 ? "entry" : "entries"}`;
                }),
              },
            ]
          : []
      }
      title="Roles"
      names={names}
      basePath={base}
      createHref={`${base}/new`}
      empty={
        <EmptyState
          illustration={<RolesIllustration />}
          title="No roles yet"
          actions={
            <Link href={`${base}/new`} className={buttonClass()}>
              New role
            </Link>
          }
        >
          A role bundles recipes and attributes into one reusable run list you
          can give to many nodes.
        </EmptyState>
      }
    />
  );
}
