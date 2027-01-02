import { orgTitle } from "@/lib/page-title";
import Link from "next/link";
import { currentUser } from "@/lib/guard";
import { policies } from "@/lib/cinc/readonly";
import { resolveSides } from "@/lib/cinc/compare-sides";
import { getPolicyRevision, parsePolicyRevisions } from "@/lib/cinc/policies";
import { groupsByRevision, listPolicyGroups } from "@/lib/cinc/policy-groups";
import { compareLocks, parsePolicyLock } from "@/lib/cinc/policy-lock";
import { orderRevisions } from "@/lib/cinc/rollout";
import { safeGet, explainRead } from "@/lib/cinc/safe-get";
import { policyHref, shortRevision } from "@/components/revision-id";
import { CompareSelects } from "@/components/rollout/compare-selects";
import { LockComparisonView } from "@/components/rollout/lock-comparison";
import { PromoteButton } from "@/components/rollout/promote-dialog";
import { buttonClass } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { previewPromotionAction, promotePolicyAction } from "../../actions";

type Params = { org: string; name: string };

export const generateMetadata = orgTitle<Params>((p) => `Compare ${p.name} · Policies`);

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

export default async function ComparePolicyPage({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { org, name: raw } = await params;
  const name = decodeURIComponent(raw);
  const query = await searchParams;
  const user = await currentUser();
  const [res, groups] = await Promise.all([
    safeGet(() => policies.get(user, org, name)),
    safeGet(() => listPolicyGroups(user, org)),
  ]);
  if ("error" in res) {
    return <p className="text-sm text-danger">{explainRead(res.error)}</p>;
  }
  const allGroups = "data" in groups ? groups.data : [];
  const pins = allGroups.map((g) => ({
    name: g.name,
    revision: g.policies.find((p) => p.policy === name)?.revision ?? null,
  }));
  const revisions = orderRevisions(
    parsePolicyRevisions(res.data),
    groupsByRevision(allGroups, name),
    new Map(),
  );
  const title = `Compare ${name}`;
  const sides = resolveSides({ from: one(query.from), to: one(query.to) }, pins, revisions);
  if (!sides) {
    return (
      <div className="space-y-4">
        <PageHeader title={title} titleClassName="font-mono" />
        <p className="text-sm text-muted">This policy has no revisions to compare.</p>
      </div>
    );
  }
  const { from, to } = sides;
  const [fromLock, toLock] = await Promise.all([
    safeGet(() => getPolicyRevision(user, org, name, from.revision)),
    safeGet(() => getPolicyRevision(user, org, name, to.revision)),
  ]);
  const failed = "error" in fromLock ? fromLock : "error" in toLock ? toLock : null;
  const path = `${policyHref(org, name)}/compare`;
  const heading = (s: typeof from) => s.group ?? shortRevision(s.revision);

  return (
    <div className="space-y-4">
      <PageHeader
        title={title}
        titleClassName="break-all font-mono"
        actions={
          <span className="flex flex-wrap gap-2">
            <Link
              href={`${path}?${new URLSearchParams({ from: to.value, to: from.value })}`}
              className={buttonClass("secondary")}
            >
              Swap
            </Link>
            {from.group !== null && from.revision !== to.revision && (
              <PromoteButton
                // The dialog's choices follow the two sides.
                key={`${from.value} ${to.value}`}
                org={org}
                policy={name}
                groups={[
                  ...pins.filter((g) => g.name === from.group),
                  ...pins.filter((g) => g.name !== from.group),
                ]}
                revision={to.revision}
                label={`Promote ${shortRevision(to.revision)} to ${from.group}`}
                variant="primary"
                onPreview={previewPromotionAction.bind(null, org, name)}
                onPromote={promotePolicyAction.bind(null, org, name)}
              />
            )}
          </span>
        }
      />
      <CompareSelects path={path} from={from.value} to={to.value} pins={pins} revisions={revisions} />
      {failed || "error" in fromLock || "error" in toLock ? (
        <p role="alert" className="text-sm text-danger">
          {explainRead(failed?.error ?? "")}
        </p>
      ) : (
        <LockComparisonView
          comparison={compareLocks(parsePolicyLock(fromLock.data), parsePolicyLock(toLock.data))}
          from={heading(from)}
          to={heading(to)}
        />
      )}
    </div>
  );
}
