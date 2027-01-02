import type { Metadata } from "next";
import Link from "next/link";
import { PlainShell } from "@/components/plain-shell";
import { currentSession } from "@/lib/guard";
import { canCreateOrgs } from "@/lib/cinc/orgs";
import { createOrganization } from "./actions";
import { NewOrganizationForm } from "./new-organization-form";

export const metadata: Metadata = { title: "New organization" };

export default async function NewOrganizationPage() {
  const { username, displayName } = await currentSession();
  const allowed = await canCreateOrgs(username);
  return (
    <PlainShell displayName={displayName}>
      {allowed ? (
        <NewOrganizationForm onCreate={createOrganization} />
      ) : (
        <div className="space-y-4">
          <Link href="/orgs" className="inline-block pb-1 text-sm text-link hover:underline">
            ← Organizations
          </Link>
          <h1 className="text-2xl font-semibold leading-8 tracking-tight">New organization</h1>
          <p className="text-sm text-muted">
            You don&apos;t have permission to create organizations. Ask a server administrator.
          </p>
        </div>
      )}
    </PlainShell>
  );
}
