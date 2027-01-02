import { loadRunListChoices } from "@/app/orgs/[org]/run-list-choices";
import { orgTitle } from "@/lib/page-title";
import { CreateObjectForm } from "@/components/create-object-form";
import { createRole } from "../actions";

export const generateMetadata = orgTitle("New role");

export default async function NewRole({
  params,
}: {
  params: Promise<{ org: string }>;
}) {
  const { org } = await params;
  const base = `/orgs/${encodeURIComponent(org)}/roles`;
  return (
    <CreateObjectForm
      kind="role"
      backHref={base}
      onCreate={createRole.bind(null, org)}
      loadChoices={loadRunListChoices.bind(null, org)}
    />
  );
}
