import { orgTitle } from "@/lib/page-title";
import { createBag } from "../actions";
import { NewBagForm } from "./new-bag-form";

export const generateMetadata = orgTitle("New data bag");

export default async function NewDataBag({
  params,
}: {
  params: Promise<{ org: string }>;
}) {
  const { org } = await params;
  return <NewBagForm org={org} onCreate={createBag.bind(null, org)} />;
}
