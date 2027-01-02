import { orgTitle } from "@/lib/page-title";
import { currentUser } from "@/lib/guard";
import { nowMs } from "@/lib/cinc/client";
import { searchNodes } from "@/lib/cinc/search-nodes";
import { explainRead } from "@/lib/cinc/safe-get";
import { parseSearch, queryOf, searchParamsOf } from "@/lib/node-query";
import { ClientKeptNotice } from "@/components/node/client-kept-notice";
import { NoNodes } from "@/components/node-search/no-nodes";
import { NodeSearch } from "@/components/node-search/node-search";
import { NodesHeader } from "@/components/node-search/nodes-header";
import { bulkNodesAction, clientNamesAction } from "./bulk-actions";
import { filterChoices } from "./filter-choices";

export const generateMetadata = orgTitle("Nodes");

export default async function NodesPage({
  params,
  searchParams,
}: {
  params: Promise<{ org: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { org } = await params;
  const query = await searchParams;
  const notice = <ClientKeptNotice org={org} deleted={query.deleted} reason={query.client_kept} />;
  const user = await currentUser();
  const orgPath = `/orgs/${encodeURIComponent(org)}`;
  const base = `${orgPath}/nodes`;
  const now = nowMs();
  const search = parseSearch(query);
  const res = await searchNodes(user, org, search, now);
  if ("error" in res) {
    return (
      <>
        {notice}
        <p className="text-sm text-danger">{explainRead(res.error)}</p>
      </>
    );
  }
  const links = { createHref: `${base}/new`, bootstrapHref: `${base}/bootstrap` };
  if ("nodes" in res && res.total === 0 && queryOf(search) === "*:*") {
    return (
      <>
        {notice}
        <NoNodes {...links} />
      </>
    );
  }
  const shared = searchParamsOf(search);
  return (
    <>
      {notice}
      <div className="space-y-4">
        <NodesHeader
          {...links}
          exportHref={
            "invalid" in res ? null : `${orgPath}/fleet/export${shared ? `?${shared}` : ""}`
          }
        />
        <NodeSearch
          search={search}
          result={res}
          generatedAt={now}
          basePath={base}
          loadChoices={filterChoices.bind(null, org)}
          loadClientNames={clientNamesAction.bind(null, org)}
          runBatch={bulkNodesAction.bind(null, org)}
        />
      </div>
    </>
  );
}
