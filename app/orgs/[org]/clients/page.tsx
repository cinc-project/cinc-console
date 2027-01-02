import { orgTitle } from "@/lib/page-title";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { buttonClass } from "@/components/ui/button";
import { currentUser } from "@/lib/guard";
import { clients } from "@/lib/cinc/readonly";
import { safeGet, explainRead } from "@/lib/cinc/safe-get";
import { nowMs } from "@/lib/cinc/client";
import { fetchSigning } from "@/lib/cinc/signing-activity";
import { signsWith } from "@/lib/signing-label";
import { ClientsTable } from "@/components/clients-table";
import { ResourceTable } from "@/components/resource-table";
import { ClientsIllustration } from "@/components/illustrations";

export const generateMetadata = orgTitle("Clients");

export default async function ClientsPage({
  params,
}: {
  params: Promise<{ org: string }>;
}) {
  const { org } = await params;
  const user = await currentUser();
  const now = nowMs();
  const [res, signing] = await Promise.all([
    safeGet(() => clients.list(user, org)),
    fetchSigning(user, org, now),
  ]);
  if ("error" in res) {
    return <p className="text-sm text-danger">{explainRead(res.error)}</p>;
  }
  const base = `/orgs/${encodeURIComponent(org)}/clients`;
  const names = Object.keys(res.data);
  // Every org is created with a validator client; on its own it still means
  // "no clients of your own yet".
  const validator = `${org}-validator`;
  const hasValidator = names.includes(validator);
  if (signing && names.some((n) => n !== validator)) {
    return (
      <ClientsTable
        basePath={base}
        since={signing.since}
        now={now}
        clients={names.map((name) => {
          const entry = signing.clients.get(name);
          return {
            name,
            lastContact: entry?.lastSigned ?? null,
            signsWith: signsWith(entry?.version ?? null),
          };
        })}
      />
    );
  }
  return (
    <ResourceTable
      kind="clients"
      description="API identities. Every node signs its requests as one."
      createLabel="New client"
      title="Clients"
      names={names}
      basePath={base}
      createHref={`${base}/new`}
      builtIn={[validator]}
      empty={
        <EmptyState
          illustration={<ClientsIllustration />}
          title={
            hasValidator ? (
              <>
                Only <code className="font-mono">{validator}</code> so far
              </>
            ) : (
              "No clients yet"
            )
          }
          actions={
            <>
              <Link href={`${base}/new`} className={buttonClass()}>
                New client
              </Link>
              {hasValidator && (
                <Link
                  href={`${base}/${encodeURIComponent(validator)}`}
                  className="text-sm text-link hover:underline"
                >
                  View <span className="font-mono">{validator}</span>
                </Link>
              )}
            </>
          }
        >
          Clients are API identities. Each node gets its own when it&apos;s
          bootstrapped; create one for CI jobs or scripts.
        </EmptyState>
      }
    />
  );
}
