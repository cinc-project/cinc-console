import { orgTitle } from "@/lib/page-title";
import { NewObjectForm } from "@/components/new-object-form";
import { createNode } from "../actions";

export const generateMetadata = orgTitle("New node");

export default async function NewNode({
  params,
}: {
  params: Promise<{ org: string }>;
}) {
  const { org } = await params;
  const base = `/orgs/${encodeURIComponent(org)}/nodes`;
  const initialJson = JSON.stringify(
    { name: "", chef_environment: "_default", run_list: [], normal: {} },
    null,
    2,
  );
  return (
    <NewObjectForm
      kind="nodes"
      title="New node"
      backHref={base}
      onCreate={createNode.bind(null, org)}
      initialJson={initialJson}
      nameKind="node"
    />
  );
}
