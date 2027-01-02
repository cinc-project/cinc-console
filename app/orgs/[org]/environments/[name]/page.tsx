import { orgTitle } from "@/lib/page-title";
import { permissionsHref } from "@/lib/acl-kinds";
import { currentUser } from "@/lib/guard";
import { makeResource } from "@/lib/cinc/resource";
import { safeGet, explainRead } from "@/lib/cinc/safe-get";
import { permissionsDenied } from "@/lib/cinc/acl-access";
import { ObjectEditor } from "@/components/object-editor";
import { environmentInUse } from "@/components/used-by/in-use";
import { EnvironmentUsedBy } from "@/components/used-by/used-by-field";
import { environmentUsage } from "@/lib/cinc/used-by";
import { EnvironmentDetails } from "@/components/details/environment-details";
import {
  saveEnvironment,
  deleteEnvironment,
  createEnvironment,
} from "../actions";

const environments = makeResource("environments");

export const generateMetadata = orgTitle<{ org: string; name: string }>((p) => `${p.name} · Environments`);

export default async function EnvironmentDetail({
  params,
}: {
  params: Promise<{ org: string; name: string }>;
}) {
  const { org, name: raw } = await params;
  const name = decodeURIComponent(raw);
  const user = await currentUser();
  const base = `/orgs/${encodeURIComponent(org)}/environments`;
  const [res, denied, usage] = await Promise.all([
    safeGet(() => environments.get(user, org, name)),
    permissionsDenied(user, org, { kind: "environments", name }),
    environmentUsage(user, org, name),
  ]);
  if ("error" in res) {
    return <p className="text-sm text-danger">{explainRead(res.error)}</p>;
  }
  const usedBy = <EnvironmentUsedBy org={org} environment={name} usage={usage} />;
  const compareHref = `${base}/compare?${new URLSearchParams({ to: name })}`;
  if (name === "_default") {
    return (
      <ObjectEditor
      kind="environments"
        name={name}
        initialJson={JSON.stringify(res.data, null, 2)}
        details={<EnvironmentDetails data={res.data} usedBy={usedBy} />}
        backHref={base}
        compareHref={compareHref}
        permissionsHref={permissionsHref(org, { kind: "environments", name })}
        permissionsDenied={denied}
        onDuplicate={createEnvironment.bind(null, org)}
        nameKind="environment"
        readOnly={true}
      />
    );
  }
  return (
    <ObjectEditor
      kind="environments"
      name={name}
      initialJson={JSON.stringify(res.data, null, 2)}
      details={
        <EnvironmentDetails
          data={res.data}
          usedBy={usedBy}
          onSaveOverview={saveEnvironment.bind(null, org, name)}
          onSaveConstraints={saveEnvironment.bind(null, org, name)}
        />
      }
      backHref={base}
      compareHref={compareHref}
      inUse={environmentInUse(org, name, usage)}
      permissionsHref={permissionsHref(org, { kind: "environments", name })}
      permissionsDenied={denied}
      onSave={saveEnvironment.bind(null, org, name)}
      onDelete={deleteEnvironment.bind(null, org, name)}
      onDuplicate={createEnvironment.bind(null, org)}
      nameKind="environment"
    />
  );
}
