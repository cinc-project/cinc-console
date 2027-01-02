import { GitCompare } from "lucide-react";
import { orgTitle } from "@/lib/page-title";
import Link from "next/link";
import { permissionsHref } from "@/lib/acl-kinds";
import { currentUser } from "@/lib/guard";
import { policies } from "@/lib/cinc/readonly";
import { nowMs } from "@/lib/cinc/client";
import { parsePolicyRevisions } from "@/lib/cinc/policies";
import { groupsByRevision, listPolicyGroups, listPolicyNodes } from "@/lib/cinc/policy-groups";
import { orderRevisions, revisionUse, rolloutOf } from "@/lib/cinc/rollout";
import { safeGet, explainRead } from "@/lib/cinc/safe-get";
import { permissionsDenied } from "@/lib/cinc/acl-access";
import { ObjectEditor } from "@/components/object-editor";
import { PolicyRevisions } from "@/components/details/policy-revisions";
import { compareHref } from "@/components/revision-id";
import { WhereItRuns } from "@/components/rollout/where-it-runs";
import { buttonClass } from "@/components/ui/button";
import {
  deletePolicyAction,
  deletePolicyRevisionAction,
  previewPromotionAction,
  promotePolicyAction,
} from "../actions";

export const generateMetadata = orgTitle<{ org: string; name: string }>((p) => `${p.name} · Policies`);

export default async function PolicyDetail({
  params,
}: {
  params: Promise<{ org: string; name: string }>;
}) {
  const { org, name: raw } = await params;
  const name = decodeURIComponent(raw);
  const user = await currentUser();
  const now = nowMs();
  const [res, groups, nodes, denied] = await Promise.all([
    safeGet(() => policies.get(user, org, name)),
    // Each degrades on its own: a user who can't list groups or search nodes
    // still gets the policy and its revisions.
    safeGet(() => listPolicyGroups(user, org)),
    safeGet(() => listPolicyNodes(user, org, name)),
    permissionsDenied(user, org, { kind: "policies", name }),
  ]);
  if ("error" in res) {
    return <p className="text-sm text-danger">{explainRead(res.error)}</p>;
  }
  const allGroups = "data" in groups ? groups.data : [];
  const allNodes = "data" in nodes ? nodes.data : null;
  const pinnedIn = groupsByRevision(allGroups, name);
  const use = allNodes && revisionUse(allNodes);
  const pins = allGroups.map((g) => ({
    name: g.name,
    revision: g.policies.find((p) => p.policy === name)?.revision ?? null,
  }));
  const rollouts = pins
    .flatMap((g) =>
      g.revision === null
        ? []
        : [
            {
              group: g.name,
              revision: g.revision,
              rollout:
                allNodes &&
                // Only the counts are shown here, so the reasons (and the
                // signing read they need) are left to the group's page.
                rolloutOf(
                  allNodes.filter((n) => n.policyGroup === g.name),
                  g.revision,
                  null,
                  now,
                ),
            },
          ],
    )
    // Smallest first: usually the order a change is promoted in.
    .sort(
      (a, b) =>
        (a.rollout?.total ?? 0) - (b.rollout?.total ?? 0) || a.group.localeCompare(b.group),
    );
  const revisions = orderRevisions(parsePolicyRevisions(res.data), pinnedIn, use ?? new Map());
  const allRevisions = revisions.length === 1 ? "its only revision" : `all ${revisions.length} revisions`;
  const promote = {
    onPreview: previewPromotionAction.bind(null, org, name),
    onPromote: promotePolicyAction.bind(null, org, name),
  };
  return (
    <ObjectEditor
      kind="policies"
      name={name}
      initialJson={JSON.stringify(res.data, null, 2)}
      actions={
        revisions.length > 1 && (
          <Link href={compareHref(org, name)} className={buttonClass("secondary")}>
            <GitCompare aria-hidden="true" className="h-4 w-4" />
            Compare revisions
          </Link>
        )
      }
      details={
        <div className="space-y-4">
          {"error" in groups ? (
            <p className="text-sm text-muted">
              Where it runs isn&apos;t shown: {explainRead(groups.error)}
            </p>
          ) : (
            <WhereItRuns
              org={org}
              policy={name}
              items={rollouts}
              groups={pins}
              promote={promote}
            />
          )}
          <PolicyRevisions
            org={org}
            name={name}
            revisions={revisions.map((revision) => ({
              revision,
              groups: pinnedIn.get(revision) ?? [],
              nodes: use && (use.get(revision) ?? 0),
            }))}
            groups={pins}
            promote={promote}
            onDeleteRevision={deletePolicyRevisionAction.bind(null, org, name)}
          />
        </div>
      }
      backHref={`/orgs/${encodeURIComponent(org)}/policies`}
      permissionsHref={permissionsHref(org, { kind: "policies", name: name })}
      permissionsDenied={denied}
      onDelete={deletePolicyAction.bind(null, org, name)}
      deletion={{
        label: "Delete policy",
        title: `Delete policy ${name}?`,
        confirmLabel: `Delete ${allRevisions}`,
        body: (
          <>
            This permanently deletes <strong>{allRevisions}</strong> of{" "}
            <span className="font-mono">{name}</span>. This cannot be undone.
            {pins.some((g) => g.revision) && (
              <>
                {" "}
                It is pinned in{" "}
                <span className="font-mono">
                  {pins.filter((g) => g.revision).map((g) => g.name).join(", ")}
                </span>
                , and nodes there can&apos;t fetch it until it is pushed again.
              </>
            )}
          </>
        ),
      }}
      readOnly={true}
    />
  );
}
