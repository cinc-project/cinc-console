import { orgTitle } from "@/lib/page-title";
import Link from "next/link";
import { currentUser } from "@/lib/guard";
import { getPolicyRevision, listPolicyRevisions } from "@/lib/cinc/policies";
import { groupsByRevision, listPolicyGroups, listPolicyNodes } from "@/lib/cinc/policy-groups";
import { parsePolicyLock } from "@/lib/cinc/policy-lock";
import { revisionUse } from "@/lib/cinc/rollout";
import { safeGet, explainRead } from "@/lib/cinc/safe-get";
import { ObjectEditor } from "@/components/object-editor";
import { LockDetails } from "@/components/rollout/lock-details";
import { canPromote } from "@/components/rollout/can-promote";
import { PromoteButton } from "@/components/rollout/promote-dialog";
import { RevisionId, compareHref, policyHref, shortRevision } from "@/components/revision-id";
import { buttonClass } from "@/components/ui/button";
import { previewPromotionAction, promotePolicyAction } from "../../../actions";

type Params = { org: string; name: string; revision: string };

export const generateMetadata = orgTitle<Params>(
  (p) => `${shortRevision(p.revision)} · ${p.name} · Policies`,
);

function list(names: string[]): string {
  return names.length < 2
    ? names.join("")
    : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export default async function PolicyRevisionPage({ params }: { params: Promise<Params> }) {
  const p = await params;
  const org = p.org;
  const name = decodeURIComponent(p.name);
  const revision = decodeURIComponent(p.revision);
  const user = await currentUser();
  const [res, groups, nodes, revisions] = await Promise.all([
    safeGet(() => getPolicyRevision(user, org, name, revision)),
    safeGet(() => listPolicyGroups(user, org)),
    safeGet(() => listPolicyNodes(user, org, name)),
    safeGet(() => listPolicyRevisions(user, org, name)),
  ]);
  if ("error" in res) {
    return <p className="text-sm text-danger">{explainRead(res.error)}</p>;
  }
  const allGroups = "data" in groups ? groups.data : [];
  const pinned = groupsByRevision(allGroups, name).get(revision) ?? [];
  const pins = allGroups.map((g) => ({
    name: g.name,
    revision: g.policies.find((x) => x.policy === name)?.revision ?? null,
  }));
  const ran = "data" in nodes ? (revisionUse(nodes.data).get(revision) ?? 0) : null;

  return (
    <ObjectEditor
      kind="policies"
      name={revision}
      title={<RevisionId revision={revision} />}
      description={
        <>
          Revision of{" "}
          <Link href={policyHref(org, name)} className="text-muted hover:text-link">
            {name}
          </Link>
          {"data" in groups && (pinned.length ? `, pinned in ${list(pinned)}` : ", not pinned in any group")}
          .{ran !== null && ` Last run by ${ran} node${ran === 1 ? "" : "s"}.`}
        </>
      }
      initialJson={JSON.stringify(res.data, null, 2)}
      details={<LockDetails lock={parsePolicyLock(res.data)} />}
      actions={
        <>
          {"data" in revisions && revisions.data.length > 1 && (
            <Link
              href={compareHref(org, name, { to: { revision } })}
              className={buttonClass("secondary")}
            >
              Compare
            </Link>
          )}
          {canPromote(pins, revision) && (
            <PromoteButton
              org={org}
              policy={name}
              groups={pins}
              revision={revision}
              label="Promote"
              variant="primary"
              onPreview={previewPromotionAction.bind(null, org, name)}
              onPromote={promotePolicyAction.bind(null, org, name)}
            />
          )}
        </>
      }
      backHref={policyHref(org, name)}
      readOnly
    />
  );
}
