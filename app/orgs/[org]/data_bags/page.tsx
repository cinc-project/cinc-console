import { bagSizes } from "@/lib/cinc/list-details";
import { cellsFrom } from "@/lib/table-cells";
import { orgTitle } from "@/lib/page-title";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { buttonClass } from "@/components/ui/button";
import { currentUser } from "@/lib/guard";
import { dataBags } from "@/lib/cinc/databags";
import { safeGet, explainRead } from "@/lib/cinc/safe-get";
import { ResourceTable } from "@/components/resource-table";
import { DataBagsIllustration } from "@/components/illustrations";

export const generateMetadata = orgTitle("Data Bags");

export default async function DataBagsPage({
  params,
}: {
  params: Promise<{ org: string }>;
}) {
  const { org } = await params;
  const user = await currentUser();
  const base = `/orgs/${encodeURIComponent(org)}/data_bags`;
  const res = await safeGet(() => dataBags.list(user, org));
  if ("error" in res) {
    return <p className="text-sm text-danger">{explainRead(res.error)}</p>;
  }
  const bags = Object.keys(res.data);
  const sizes = await bagSizes(user, org, bags);
  return (
    <ResourceTable
      kind="data_bags"
      description="Shared JSON your recipes read, including encrypted secrets."
      createLabel="New data bag"
      columns={
        sizes
          ? [{ label: "Items", className: "tabular-nums", cells: cellsFrom(bags, (b) => sizes.get(b)) }]
          : []
      }
      title="Data Bags"
      names={bags}
      basePath={base}
      createHref={`${base}/new`}
      empty={
        <EmptyState
          illustration={<DataBagsIllustration />}
          title="No data bags yet"
          actions={
            <Link href={`${base}/new`} className={buttonClass()}>
              New data bag
            </Link>
          }
        >
          Data bags hold global JSON your recipes can read, such as user
          lists, settings and encrypted secrets.
        </EmptyState>
      }
    />
  );
}
