import { orgTitle } from "@/lib/page-title";
import { NewClientForm } from "./new-client-form";
import { createClientAction } from "../actions";

export const generateMetadata = orgTitle("New client");

export default async function NewClientPage({
  params,
}: {
  params: Promise<{ org: string }>;
}) {
  const { org } = await params;
  return <NewClientForm org={org} onCreate={createClientAction.bind(null, org)} />;
}
