import { orgTitle } from "@/lib/page-title";
import { permissionsHref } from "@/lib/acl-kinds";
import { currentUser } from "@/lib/guard";
import { nowMs } from "@/lib/cinc/client";
import { policies } from "@/lib/cinc/readonly";
import { parsePolicyRevisions } from "@/lib/cinc/policies";
import {
  getPolicyGroup,
  groupsByRevision,
  listPolicyGroupNodes,
  listPolicyGroups,
  parsePolicyGroup,
} from "@/lib/cinc/policy-groups";
import { orderRevisions, revisionUse, rolloutOf } from "@/lib/cinc/rollout";
import { fetchSigning } from "@/lib/cinc/signing-activity";
import { safeGet, explainRead } from "@/lib/cinc/safe-get";
import { permissionsDenied } from "@/lib/cinc/acl-access";
import { ObjectEditor } from "@/components/object-editor";
import { PolicyGroupNodes } from "@/components/details/policy-group-nodes";
import { PinnedPolicy } from "@/components/rollout/pinned-policy";
import { Section } from "@/components/ui/section";
import { deletePolicyGroupAction, removePolicyFromGroupAction } from "../actions";
import { previewPromotionAction, promotePolicyAction } from "../../policies/actions";

export const generateMetadata = orgTitle<{ org: string; name: string }>((p) => `${p.name} · Policy Groups`);

export default async function PolicyGroupDetail({
  params,
}: {
  params: Promise<{ org: string; name: string }>;
}) {
  const { org, name: raw } = await params;
  const name = decodeURIComponent(raw);
  const user = await currentUser();
  const now = nowMs();
  const [res, nodes, groups, policyList, signing, denied] = await Promise.all([
    safeGet(() => getPolicyGroup(user, org, name)),
    safeGet(() => listPolicyGroupNodes(user, org, name)),
    safeGet(() => listPolicyGroups(user, org)),
    // One call lists every policy's revisions, for "Change revision".
    safeGet(() => policies.list(user, org)),
    fetchSigning(user, org, now),
    permissionsDenied(user, org, { kind: "policy_groups", name }),
  ]);
  if ("error" in res) {
    return <p className="text-sm text-danger">{explainRead(res.error)}</p>;
  }
  const { policies: pins } = parsePolicyGroup(name, res.data);
  const allGroups = "data" in groups ? groups.data : [];
  const allNodes = "data" in nodes ? nodes.data : null;
  const pinned = new Set(pins.map((p) => p.policy));
  const unpinned = allNodes?.filter((n) => n.policyName === null || !pinned.has(n.policyName)) ?? [];
  return (
    <ObjectEditor
      kind="policy_groups"
      name={name}
      initialJson={JSON.stringify(res.data, null, 2)}
      onDelete={deletePolicyGroupAction.bind(null, org, name)}
      deletion={{
        label: "Delete group",
        title: `Delete policy group ${name}?`,
        confirmLabel: "Delete group",
        body: (
          <>
            This deletes <span className="font-mono">{name}</span>
            {pins.length > 0 &&
              ` and unpins ${pins.length === 1 ? "its policy" : `all ${pins.length} of its policies`}`}
            . Nodes in the group can&apos;t fetch a policy until one is promoted or pushed to it
            again. Policies and their revisions are kept.
          </>
        ),
      }}
      details={
        <div className="space-y-4">
          {pins.length === 0 && (
            <Section title="Pinned policies">
              <p className="text-sm text-muted">
                No policies are pinned in this group. Promote a revision to{" "}
                <span className="font-mono">{name}</span> from its policy&apos;s page, or push one
                from your workstation.
              </p>
            </Section>
          )}
          {pins.map(({ policy, revision }) => {
            const mine = allNodes?.filter((n) => n.policyName === policy) ?? null;
            const listed = "data" in policyList ? policyList.data[policy] : undefined;
            return (
              <PinnedPolicy
                key={policy}
                org={org}
                group={name}
                policy={policy}
                revision={revision}
                rollout={mine && rolloutOf(mine, revision, signing, now)}
                rolloutError={"error" in nodes ? explainRead(nodes.error) : undefined}
                now={now}
                groups={allGroups.map((g) => ({
                  name: g.name,
                  revision: g.policies.find((p) => p.policy === policy)?.revision ?? null,
                }))}
                revisions={orderRevisions(
                  parsePolicyRevisions(listed),
                  groupsByRevision(allGroups, policy),
                  mine ? revisionUse(mine) : new Map(),
                )}
                promote={{
                  onPreview: previewPromotionAction.bind(null, org, policy),
                  onPromote: promotePolicyAction.bind(null, org, policy),
                }}
                onRemove={removePolicyFromGroupAction.bind(null, org, name, policy)}
              />
            );
          })}
          {unpinned.length > 0 && <PolicyGroupNodes org={org} nodes={unpinned} />}
        </div>
      }
      backHref={`/orgs/${encodeURIComponent(org)}/policy_groups`}
      permissionsHref={permissionsHref(org, { kind: "policy_groups", name })}
      permissionsDenied={denied}
      readOnly={true}
    />
  );
}
