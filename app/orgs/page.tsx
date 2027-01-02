import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentSession } from "@/lib/guard";
import { canCreateOrgs, listUserOrgs } from "@/lib/cinc/orgs";
import { listMyInvites } from "@/lib/cinc/invitations";
import { safeGet, explainRead } from "@/lib/cinc/safe-get";
import { RemovalHeading } from "@/components/ui/removal-heading";
import { MyInvites } from "./my-invites";
import { acceptInvite, declineInvite } from "./actions";
import { Card } from "@/components/ui/card";
import { PlainShell } from "@/components/plain-shell";
import { buttonClass } from "@/components/ui/button";

export const metadata: Metadata = { title: "Organizations" };

export default async function OrgsPage() {
  const { username, displayName } = await currentSession();
  const [res, invitesRes, mayCreate] = await Promise.all([
    safeGet(() => listUserOrgs(username)),
    safeGet(() => listMyInvites(username)),
    canCreateOrgs(username),
  ]);
  // An invitation is only answerable here, so a failed read just hides them.
  const invites = "data" in invitesRes ? invitesRes.data : [];

  // With a single org and nothing to answer, there's nothing to pick — go
  // straight in.
  if ("data" in res && res.data.length === 1 && invites.length === 0) {
    redirect(`/orgs/${encodeURIComponent(res.data[0].name)}`);
  }

  return (
    <PlainShell displayName={displayName}>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-semibold tracking-tight">Organizations</h1>
          {mayCreate && (
            <Link href="/new-organization" className={buttonClass()}>
              New organization
            </Link>
          )}
        </div>
        {invites.length > 0 && (
          <section className="mb-8">
            <h2 className="mb-4 text-sm uppercase tracking-wide text-muted">
              Invitations
            </h2>
            <MyInvites
              items={invites.map((i) => ({
                orgname: i.orgname,
                onAccept: acceptInvite.bind(null, i.id),
                onDecline: declineInvite.bind(null, i.id),
              }))}
            />
          </section>
        )}

        <RemovalHeading
          count={invites.length}
          className="mb-4 text-sm uppercase tracking-wide text-muted"
        >
          Your organizations
        </RemovalHeading>

        {"error" in res ? (
          <p className="text-sm text-danger">{explainRead(res.error)}</p>
        ) : res.data.length === 0 ? (
          <p className="text-muted">
            You don&apos;t belong to any organizations.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {res.data.map((o) => (
              <Link key={o.name} href={`/orgs/${encodeURIComponent(o.name)}`}>
                <Card className="transition-colors hover:border-primary">
                  <div className="font-medium">{o.full_name ?? o.name}</div>
                  <div className="text-sm text-muted">{o.name}</div>
                </Card>
              </Link>
            ))}
          </div>
        )}
    </PlainShell>
  );
}
