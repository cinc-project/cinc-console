import { ObjectTile } from "@/components/ui/object-icon";
import { PageHeader } from "@/components/ui/page-header";
import { orgTitle } from "@/lib/page-title";
import Link from "next/link";
import { currentUser } from "@/lib/guard";
import { listContainers } from "@/lib/cinc/acl";
import { safeGet, explainRead } from "@/lib/cinc/safe-get";
import { permissionsHref } from "@/lib/acl-kinds";

export const generateMetadata = orgTitle("Permissions");

const LABELS: Record<string, string> = {
  clients: "Clients",
  containers: "Containers",
  cookbook_artifacts: "Cookbook artifacts",
  cookbooks: "Cookbooks",
  data: "Data bags",
  environments: "Environments",
  groups: "Groups",
  nodes: "Nodes",
  policies: "Policies",
  policy_groups: "Policy groups",
  roles: "Roles",
  sandboxes: "Sandboxes",
};

/**
 * Permissions that aren't on any one object: the organization's own, and each
 * container's, which decides who may create objects of that kind. An object's
 * permissions are linked from its page.
 */
export default async function PermissionsPage({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  const user = await currentUser();
  const res = await safeGet(() => listContainers(user, org));
  const link = "flex items-center gap-3 rounded-lg border border-border bg-surface p-3 text-sm text-text transition-colors hover:border-muted";

  return (
    <div className="space-y-8">
      <PageHeader
        kind="permissions"
        title="Permissions"
        description={
          <>
            Who may create objects of each type, and who runs the organization. An object&apos;s own
            permissions open from its page. Seeing or changing any of them needs{" "}
            <span className="font-mono">grant</span>.
          </>
        }
      />

      <section className="space-y-3" aria-labelledby="org-heading">
        <h2 id="org-heading" className="text-base font-semibold">
          Organization
        </h2>
        <div className="sm:max-w-sm">
          {/* permissionsHref encodes every segment; the rule can't see into it. */}
          <Link // nosemgrep: js-open-redirect
            href={permissionsHref(org, { kind: "organization" })}
            className={link}
          >
            <ObjectTile kind="organization" small />
            <span>
              <span className="block font-medium">{org}</span>
              <span className="block text-xs text-muted">Members, groups and settings</span>
            </span>
          </Link>
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="containers-heading">
        <h2 id="containers-heading" className="text-base font-semibold">
          Object types
        </h2>
        <p className="text-sm text-muted">
          A container&apos;s <span className="font-mono">create</span> permission decides
          who may make new objects of that type.
        </p>
        {"error" in res ? (
          <p className="text-sm text-danger">{explainRead(res.error)}</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {res.data.map((c) => (
              <li key={c}>
                <Link // nosemgrep: js-open-redirect
                  href={permissionsHref(org, { kind: "containers", name: c })}
                  className={link}
                >
                  <ObjectTile kind={c} small />
                  <span>
                    <span className="block font-medium">{LABELS[c] ?? c}</span>
                    <span className="block font-mono text-xs text-muted">{c}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
