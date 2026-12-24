import { orgTitle } from "@/lib/page-title";
import { getConfig } from "@/lib/config";
import { NewUserForm } from "./new-user-form";
import { createUser } from "../users/actions";

export const generateMetadata = orgTitle("New user");

export default async function NewUserPage({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  const { authMode } = getConfig();
  return <NewUserForm org={org} authMode={authMode} onCreate={createUser.bind(null, org)} />;
}
