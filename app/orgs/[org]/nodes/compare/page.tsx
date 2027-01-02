import Link from "next/link";
import { orgTitle } from "@/lib/page-title";
import { currentUser } from "@/lib/guard";
import { nodeActivity } from "@/lib/cinc/activity";
import { nowMs } from "@/lib/cinc/client";
import { compareNodes } from "@/lib/cinc/compare-nodes";
import { nodeFacts } from "@/lib/cinc/node-facts";
import { makeResource } from "@/lib/cinc/resource";
import { explainRead, safeGet } from "@/lib/cinc/safe-get";
import { fetchSigning } from "@/lib/cinc/signing-activity";
import { NodeComparisonView } from "@/components/compare/node-comparison";
import { SideSelects } from "@/components/compare/side-selects";
import { Button, buttonClass } from "@/components/ui/button";
import { CopyLinkButton } from "@/components/ui/copy-link-button";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";

const nodes = makeResource("nodes");

/** Past this many, names are typed: a select that long is no help. */
const MAX_OPTIONS = 1000;

export const generateMetadata = orgTitle("Compare nodes");

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export default async function CompareNodesPage({
  params,
  searchParams,
}: {
  params: Promise<{ org: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { org } = await params;
  const query = await searchParams;
  const user = await currentUser();
  const list = await safeGet(() => nodes.list(user, org));
  if ("error" in list) {
    return <p className="text-sm text-danger">{explainRead(list.error)}</p>;
  }
  const names = Object.keys(list.data).sort((a, b) => a.localeCompare(b));
  const known = (v: string) => (names.includes(v) ? v : "");
  const from = known(one(query.from));
  const to = known(one(query.to));
  const gone = [one(query.from), one(query.to)].filter((n) => n !== "" && !known(n));

  const now = nowMs();
  const both = from !== "" && to !== "";
  const [a, b, signing] = both
    ? await Promise.all([
        safeGet(() => nodes.get(user, org, from)),
        safeGet(() => nodes.get(user, org, to)),
        fetchSigning(user, org, now),
      ])
    : [null, null, null];
  const path = `/orgs/${encodeURIComponent(org)}/nodes/compare`;
  const here = (next: Record<string, string>) => `${path}?${new URLSearchParams({ from, to, ...next })}`;
  const contact = (name: string, data: unknown) => {
    const { ohaiTime } = nodeFacts(data);
    return { name, ohaiTime, activity: nodeActivity({ name, ohaiTime }, signing, now) };
  };

  return (
    <div className="space-y-4">
      <PageHeader
        kind="nodes"
        title="Compare nodes"
        actions={
          both && (
            <>
              <Link href={here({ from: to, to: from })} className={buttonClass("secondary")}>
                Swap
              </Link>
              <CopyLinkButton />
            </>
          )
        }
      />
      {names.length > MAX_OPTIONS ? (
        <form className="flex flex-wrap items-end gap-3">
          {(
            [
              ["from", "First node", one(query.from)],
              ["to", "Second node", one(query.to)],
            ] as const
          ).map(([side, label, value]) => (
            <div key={side} className="min-w-0 flex-1 basis-60 space-y-1.5">
              <label htmlFor={`compare-${side}`} className="block text-sm text-muted">
                {label}
              </label>
              <Input
                key={value}
                id={`compare-${side}`}
                name={side}
                defaultValue={value}
                required
                className="font-mono"
              />
            </div>
          ))}
          <Button type="submit">Compare</Button>
        </form>
      ) : (
        <SideSelects from={from} to={to} labels={["First node", "Second node"]}>
          {names.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </SideSelects>
      )}
      {gone.length > 0 && (
        <p role="alert" className="text-sm text-danger">
          {gone.join(" and ")} {gone.length === 1 ? "doesn't" : "don't"} exist in this organization.
        </p>
      )}
      {a === null || b === null ? (
        gone.length === 0 && (
          <p className="text-sm text-muted">Choose two nodes to see what differs between them.</p>
        )
      ) : "error" in a || "error" in b ? (
        <p role="alert" className="text-sm text-danger">
          {explainRead("error" in a ? a.error : "error" in b ? b.error : "")}
        </p>
      ) : (
        <NodeComparisonView
          comparison={compareNodes(a.data, b.data)}
          from={contact(from, a.data)}
          to={contact(to, b.data)}
          now={now}
          showAll={query.all === "1"}
          showAllHref={here({ all: "1" })}
          differencesHref={here({})}
        />
      )}
    </div>
  );
}
