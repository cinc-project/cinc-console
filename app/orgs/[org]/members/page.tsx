import { Plus } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { orgTitle } from "@/lib/page-title";
import Link from "next/link";
import { currentUser } from "@/lib/guard";
import { buttonClass } from "@/components/ui/button";
import { RemovalHeading } from "@/components/ui/removal-heading";
import { members, memberList } from "@/lib/cinc/members";
import { safeGet, explainRead } from "@/lib/cinc/safe-get";
import { InviteForm } from "./invite-form";
import { UsersList, GroupsList } from "./sortable-lists";
import { PendingInvites } from "./pending-invites";
import { inviteUser, removeUser, cancelInvite, createGroup } from "./actions";
import { NewGroupButton } from "./new-group-button";

export const generateMetadata = orgTitle("Members");

export default async function MembersPage({
  params,
}: {
  params: Promise<{ org: string }>;
}) {
  const { org } = await params;
  const user = await currentUser();
  const base = `/orgs/${encodeURIComponent(org)}/members`;

  const [usersRes, groupsRes, invitesRes, adminsRes] = await Promise.all([
    safeGet(() => members.listUsers(user, org)),
    safeGet(() => members.listGroups(user, org)),
    safeGet(() => members.listInvites(user, org)),
    // Only admins can read the admins group; for anyone else roles stay unknown.
    safeGet(() => members.getGroup(user, org, "admins")),
  ]);
  const admins = "data" in adminsRes ? new Set(memberList(adminsRes.data, "users")) : null;

  const showInvites = "error" in invitesRes || invitesRes.data.length > 0;
  return (
    <div className="space-y-8">
      <PageHeader
        kind="members"
        title="Members"
        description="People in this organization, and the groups that decide what they can do."
        actions={
          <Link href={`${base}/new-user`} className={buttonClass()}>
            <Plus aria-hidden="true" className="h-4 w-4" />
            New user
          </Link>
        }
      />
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <RemovalHeading
            // The invitations section goes with its last row, so its focus comes here.
            count={("data" in usersRes ? usersRes.data.length : 0) + (showInvites ? 1 : 0)}
            className="text-base font-semibold"
          >
            Users
          </RemovalHeading>
          <InviteForm onInvite={inviteUser.bind(null, org)} />
        </div>
        {"error" in usersRes ? (
          <p className="text-sm text-danger">{explainRead(usersRes.error)}</p>
        ) : usersRes.data.length === 0 ? (
          <div className="overflow-hidden rounded-lg border border-border bg-surface">
            <p className="p-4 text-sm text-muted">No users.</p>
          </div>
        ) : (
          <UsersList
            basePath={base}
            items={usersRes.data.map((d) => ({
              name: d.user.username,
              admin: admins ? admins.has(d.user.username) : null,
              onRemove: removeUser.bind(null, org, d.user.username),
            }))}
          />
        )}
      </section>

      {showInvites && (
      <section className="space-y-4">
        <RemovalHeading
          count={"data" in invitesRes ? invitesRes.data.length : 0}
          className="text-base font-semibold"
        >
          Pending invitations
        </RemovalHeading>
        {"error" in invitesRes ? (
          <p className="text-sm text-danger">{explainRead(invitesRes.error)}</p>
        ) : (
          <PendingInvites
            items={invitesRes.data.map((i) => ({
              username: i.username,
              onCancel: cancelInvite.bind(null, org, i.id),
            }))}
          />
        )}
      </section>
      )}

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Groups</h2>
          <NewGroupButton basePath={base} onCreate={createGroup.bind(null, org)} />
        </div>
        {"error" in groupsRes ? (
          <p className="text-sm text-danger">{explainRead(groupsRes.error)}</p>
        ) : Object.keys(groupsRes.data).length === 0 ? (
          <div className="overflow-hidden rounded-lg border border-border bg-surface">
            <p className="p-4 text-sm text-muted">No groups.</p>
          </div>
        ) : (
          <GroupsList basePath={base} names={Object.keys(groupsRes.data)} />
        )}
      </section>
    </div>
  );
}
