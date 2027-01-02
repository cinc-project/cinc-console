import { loadRunListChoices } from "@/app/orgs/[org]/run-list-choices";
import { orgTitle } from "@/lib/page-title";
import { permissionsHref } from "@/lib/acl-kinds";
import { currentUser } from "@/lib/guard";
import { makeResource } from "@/lib/cinc/resource";
import { safeGet, explainRead } from "@/lib/cinc/safe-get";
import { permissionsDenied } from "@/lib/cinc/acl-access";
import { ObjectEditor } from "@/components/object-editor";
import { RoleUsedBy } from "@/components/used-by/used-by-field";
import { roleInUse } from "@/components/used-by/in-use";
import { roleUsage } from "@/lib/cinc/used-by";
import { RoleDetails } from "@/components/details/role-details";
import { saveRole, deleteRole, createRole } from "../actions";

const roles = makeResource("roles");

export const generateMetadata = orgTitle<{ org: string; name: string }>((p) => `${p.name} · Roles`);

export default async function RoleDetail({
  params,
}: {
  params: Promise<{ org: string; name: string }>;
}) {
  const { org, name: raw } = await params;
  const name = decodeURIComponent(raw);
  const user = await currentUser();
  const base = `/orgs/${encodeURIComponent(org)}/roles`;
  const [res, denied, usage] = await Promise.all([
    safeGet(() => roles.get(user, org, name)),
    permissionsDenied(user, org, { kind: "roles", name }),
    roleUsage(user, org, name),
  ]);
  if ("error" in res) {
    return <p className="text-sm text-danger">{explainRead(res.error)}</p>;
  }
  return (
    <ObjectEditor
      kind="roles"
      name={name}
      initialJson={JSON.stringify(res.data, null, 2)}
      details={
        <RoleDetails
          data={res.data}
          onSaveRunList={saveRole.bind(null, org, name)}
          onSaveOverview={saveRole.bind(null, org, name)}
          loadChoices={loadRunListChoices.bind(null, org)}
          usedBy={<RoleUsedBy org={org} role={name} usage={usage} />}
        />
      }
      backHref={base}
      inUse={roleInUse(org, name, usage)}
      permissionsHref={permissionsHref(org, { kind: "roles", name: name })}
      permissionsDenied={denied}
      onSave={saveRole.bind(null, org, name)}
      onDelete={deleteRole.bind(null, org, name)}
      onDuplicate={createRole.bind(null, org)}
      nameKind="role"
    />
  );
}
