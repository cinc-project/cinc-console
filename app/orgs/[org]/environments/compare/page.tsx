import Link from "next/link";
import { orgTitle } from "@/lib/page-title";
import { currentUser } from "@/lib/guard";
import { compareEnvironments } from "@/lib/cinc/compare-environments";
import { environmentCookbooks } from "@/lib/cinc/cookbooks";
import { makeResource } from "@/lib/cinc/resource";
import { explainRead, safeGet } from "@/lib/cinc/safe-get";
import { EnvironmentComparisonView } from "@/components/compare/environment-comparison";
import { SideSelects } from "@/components/compare/side-selects";
import { buttonClass } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";

const environments = makeResource("environments");

export const generateMetadata = orgTitle("Compare environments");

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

export default async function CompareEnvironmentsPage({
  params,
  searchParams,
}: {
  params: Promise<{ org: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { org } = await params;
  const query = await searchParams;
  const user = await currentUser();
  const list = await safeGet(() => environments.list(user, org));
  if ("error" in list) {
    return <p className="text-sm text-danger">{explainRead(list.error)}</p>;
  }
  // `_default` last: it holds no pins, so it's rarely what someone means.
  const names = Object.keys(list.data).sort(
    (a, b) => Number(a === "_default") - Number(b === "_default") || a.localeCompare(b),
  );
  if (names.length < 2) {
    return (
      <div className="space-y-4">
        <PageHeader kind="environments" title="Compare environments" />
        <p className="text-sm text-muted">This organization has only one environment.</p>
      </div>
    );
  }
  const known = (v: string | undefined) => (v !== undefined && names.includes(v) ? v : null);
  const asked = { from: known(one(query.from)), to: known(one(query.to)) };
  const from = asked.from ?? names.find((n) => n !== asked.to) ?? names[0];
  const to = asked.to ?? names.find((n) => n !== from) ?? names[0];

  const load = (name: string) =>
    safeGet(async () => {
      const [data, versions] = await Promise.all([
        environments.get(user, org, name),
        environmentCookbooks(user, org, name),
      ]);
      return { name, data, versions };
    });
  const [a, b] = await Promise.all([load(from), load(to)]);
  const base = `/orgs/${encodeURIComponent(org)}/environments`;
  const here = (next: Record<string, string>) =>
    `${base}/compare?${new URLSearchParams({ from, to, ...next })}`;

  return (
    <div className="space-y-4">
      <PageHeader
        kind="environments"
        title="Compare environments"
        actions={
          <>
            <Link href={here({ from: to, to: from })} className={buttonClass("secondary")}>
              Swap
            </Link>
            {to !== "_default" && (
              <Link href={`${base}/${encodeURIComponent(to)}`} className={buttonClass()}>
                Edit {to}&apos;s pins
              </Link>
            )}
          </>
        }
      />
      <SideSelects from={from} to={to}>
        {names.map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </SideSelects>
      {"error" in a || "error" in b ? (
        <p role="alert" className="text-sm text-danger">
          {explainRead("error" in a ? a.error : "error" in b ? b.error : "")}
        </p>
      ) : (
        <EnvironmentComparisonView
          comparison={compareEnvironments(a.data, b.data)}
          from={from}
          to={to}
          showSame={query.same === "1"}
          showSameHref={here({ same: "1" })}
          hideSameHref={here({})}
        />
      )}
    </div>
  );
}
