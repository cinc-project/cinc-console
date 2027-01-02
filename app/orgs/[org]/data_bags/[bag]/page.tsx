import { orgTitle } from "@/lib/page-title";
import { permissionsHref } from "@/lib/acl-kinds";
import Link from "next/link";
import { currentUser } from "@/lib/guard";
import { bagEncryption } from "@/lib/cinc/databag-search";
import { Badge } from "@/components/details/primitives";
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

/** How much of an item is encrypted; unknown when the search doesn't have it. */
function ItemContents({ count }: { count?: { encrypted: number; total: number } }) {
  if (!count) return <span className="text-muted">—</span>;
  if (count.encrypted === 0) return <span className="text-muted">Not encrypted</span>;
  if (count.encrypted === count.total) return <Badge tone="primary">Encrypted</Badge>;
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Badge tone="primary">Partly encrypted</Badge>
      <span className="text-muted">
        {count.encrypted} of {count.total} values
      </span>
    </span>
  );
}

export default async function DataBagItemsPage({
  params,
}: {
  params: Promise<{ org: string; bag: string }>;
}) {
  const { org, bag: raw } = await params;
  const bag = decodeURIComponent(raw);
  const user = await currentUser();
  const base = `/orgs/${encodeURIComponent(org)}/data_bags/${encodeURIComponent(bag)}`;
  const [res, denied, encryption] = await Promise.all([
    safeGet(() => dataBags.listItems(user, org, bag)),
    permissionsDenied(user, org, { kind: "data", name: bag }),
    bagEncryption(user, org, bag),
  ]);
  if ("error" in res) {
    return <p className="text-sm text-danger">{explainRead(res.error)}</p>;
  }
  const items = Object.keys(res.data);
  return (
    <ResourceTable
        title={bag}
        names={items}
        basePath={base}
        createHref={`${base}/new`}
        contents={Object.fromEntries(
          items.map((id) => [id, <ItemContents key={id} count={encryption?.get(id)} />]),
        )}
        actions={
          <>
            <PermissionsButton
              href={permissionsHref(org, { kind: "data", name: bag })}
              denied={denied}
            />
            <DeleteBagButton
              org={org}
              bag={bag}
              itemCount={items.length}
              onDelete={deleteBag.bind(null, org, bag)}
            />
          </>
        }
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
  );
}
