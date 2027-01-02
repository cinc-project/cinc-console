import { buttonClass } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import Link from "next/link";
import { currentUser } from "@/lib/guard";
import { getAcl } from "@/lib/cinc/acl";
import { safeGet, explainRead } from "@/lib/cinc/safe-get";
import { AclEditor } from "@/components/acl-editor";
import { KIND_LABELS, type AclKind, type AclTarget } from "@/lib/acl-kinds";
import { savePermission } from "./actions";

/** Where a target's own page is in the console, for the back link. */
function objectHref(org: string, target: AclTarget): string {
  const base = `/orgs/${encodeURIComponent(org)}`;
  if (target.kind === "organization") return `${base}/permissions`;
  const n = encodeURIComponent(target.name);
  const pages: Partial<Record<AclKind, string>> = {
    nodes: `${base}/nodes/${n}`,
    roles: `${base}/roles/${n}`,
    environments: `${base}/environments/${n}`,
    data: `${base}/data_bags/${n}`,
    clients: `${base}/clients/${n}`,
    groups: `${base}/members/groups/${n}`,
    cookbooks: `${base}/cookbooks/${n}`,
    policies: `${base}/policies/${n}`,
    policy_groups: `${base}/policy_groups/${n}`,
    users: `${base}/members/users/${n}`,
  };
  return pages[target.kind] ?? `${base}/permissions`;
}

/** One target's ACL, editable when the server lets the viewer read it. */
export async function AclPage({ org, target }: { org: string; target: AclTarget }) {
  const user = await currentUser();
  const res = await safeGet(() => getAcl(user, org, target));
  const isOrg = target.kind === "organization";
  const kindLabel = isOrg ? "organization" : KIND_LABELS[target.kind].toLowerCase();

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <PageHeader
          kind="permissions"
          title={isOrg ? org : target.name}
          titleClassName="break-all font-mono"
          description={isOrg ? "Permissions for the organization" : `Permissions for this ${kindLabel}`}
          actions={
            !isOrg &&
            target.kind !== "containers" && (
              <Link href={objectHref(org, target)} className={buttonClass("secondary")}>
                Open {kindLabel}
              </Link>
            )
          }
        />
        {target.kind === "containers" && (
          <p className="text-sm text-muted">
            A container&apos;s <span className="font-mono">create</span> decides who may
            make new {target.name}. The other permissions are the defaults for listing them.
          </p>
        )}
        {target.kind === "organization" && (
          <p className="text-sm text-muted">
            Removing a member from the organization takes{" "}
            <span className="font-mono">update</span> here.
          </p>
        )}
      </div>
      {"error" in res ? (
        <p className="text-sm text-danger">
          {res.error === "forbidden"
            ? "You need grant permission here to see these permissions."
            : explainRead(res.error)}
        </p>
      ) : (
        <AclEditor acl={res.data} onSave={savePermission.bind(null, org, target)} />
      )}
    </div>
  );
}
