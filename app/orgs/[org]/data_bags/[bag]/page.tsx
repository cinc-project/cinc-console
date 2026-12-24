import { orgTitle } from "@/lib/page-title";
import { permissionsHref } from "@/lib/acl-kinds";
import Link from "next/link";
import { currentUser } from "@/lib/guard";
import { dataBags } from "@/lib/cinc/databags";
import { safeGet, explainRead } from "@/lib/cinc/safe-get";
import { permissionsDenied } from "@/lib/cinc/acl-access";
import { PermissionsButton } from "@/components/permissions-button";
import { ResourceTable } from "@/components/resource-table";
import { EmptyState } from "@/components/empty-state";
import { DataBagsIllustration } from "@/components/illustrations";
import { buttonClass } from "@/components/ui/button";
import { DeleteBagButton } from "./delete-bag-button";
import { deleteBag } from "../actions";

export const generateMetadata = orgTitle<{ org: string; bag: string }>((p) => `${p.bag} · Data Bags`);

export default async function DataBagItemsPage({
  params,
}: {
  params: Promise<{ org: string; bag: string }>;
}) {
  const { org, bag: raw } = await params;
  const bag = decodeURIComponent(raw);
  const user = await currentUser();
  const base = `/orgs/${encodeURIComponent(org)}/data_bags/${encodeURIComponent(bag)}`;
  const [res, denied] = await Promise.all([
    safeGet(() => dataBags.listItems(user, org, bag)),
    permissionsDenied(user, org, { kind: "data", name: bag }),
  ]);
  if ("error" in res) {
    return <p className="text-sm text-danger">{explainRead(res.error)}</p>;
  }
  const items = Object.keys(res.data);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Link
          href={`/orgs/${encodeURIComponent(org)}/data_bags`}
          className="text-sm text-muted hover:text-text"
        >
          ← back
        </Link>
        <div className="flex gap-2">
        <PermissionsButton href={permissionsHref(org, { kind: "data", name: bag })} denied={denied} />
        <DeleteBagButton
          org={org}
          bag={bag}
          itemCount={items.length}
          onDelete={deleteBag.bind(null, org, bag)}
        />
        </div>
      </div>
      <ResourceTable
        title={bag}
        names={items}
        basePath={base}
        createHref={`${base}/new`}
        empty={
          <EmptyState
            illustration={<DataBagsIllustration />}
            title="This data bag is empty"
            actions={
              <Link href={`${base}/new`} className={buttonClass()}>
                New item
              </Link>
            }
          >
            Each item is a JSON document with an{" "}
            <code className="font-mono">id</code> that recipes look up by bag
            and item name.
          </EmptyState>
        }
      />
    </div>
  );
}
