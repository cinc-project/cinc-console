import { orgTitle } from "@/lib/page-title";
import { currentUser } from "@/lib/guard";
import { dataBags } from "@/lib/cinc/databags";
import { safeGet, explainRead } from "@/lib/cinc/safe-get";
import { ObjectEditor } from "@/components/object-editor";
import { DataBagItemDetails } from "@/components/details/data-bag-item-details";
import { saveItem, deleteItem } from "../../actions";

export const generateMetadata = orgTitle<{ org: string; bag: string; id: string }>((p) => `${p.id} · ${p.bag}`);

export default async function DataBagItemDetail({
  params,
}: {
  params: Promise<{ org: string; bag: string; id: string }>;
}) {
  const { org, bag: rawBag, id: rawId } = await params;
  const bag = decodeURIComponent(rawBag);
  const id = decodeURIComponent(rawId);
  const user = await currentUser();
  const base = `/orgs/${encodeURIComponent(org)}/data_bags/${encodeURIComponent(bag)}`;
  const res = await safeGet(() => dataBags.getItem(user, org, bag, id));
  if ("error" in res) {
    return <p className="text-sm text-danger">{explainRead(res.error)}</p>;
  }
  return (
    <ObjectEditor
      kind="data_bags"
      name={id}
      initialJson={JSON.stringify(res.data, null, 2)}
      details={<DataBagItemDetails data={res.data} bag={bag} id={id} />}
      backHref={base}
      mayBeEncrypted
      onSave={saveItem.bind(null, org, bag, id)}
      onDelete={deleteItem.bind(null, org, bag, id)}
    />
  );
}
