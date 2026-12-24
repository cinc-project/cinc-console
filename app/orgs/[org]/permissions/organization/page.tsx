import { orgTitle } from "@/lib/page-title";
import { AclPage } from "../acl-page";

export const generateMetadata = orgTitle("Organization permissions");

export default async function OrgPermissions({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  return <AclPage org={org} target={{ kind: "organization" }} />;
}
