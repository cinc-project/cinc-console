import { orgTitle } from "@/lib/page-title";
import { NewObjectForm } from "@/components/new-object-form";
import { createItem } from "../../actions";

export const generateMetadata = orgTitle<{ org: string; bag: string }>((p) => `New item in ${p.bag}`);

export default async function NewDataBagItem({
  params,
}: {
  params: Promise<{ org: string; bag: string }>;
}) {
  const { org, bag: raw } = await params;
  const bag = decodeURIComponent(raw);
  const base = `/orgs/${encodeURIComponent(org)}/data_bags/${encodeURIComponent(bag)}`;
  const initialJson = JSON.stringify({ id: "" }, null, 2);
  return (
    <NewObjectForm
      kind="data_bags"
      title="New item"
      backHref={base}
      onCreate={createItem.bind(null, org, bag)}
      initialJson={initialJson}
      nameKind="data_bag_item"
    />
  );
}
