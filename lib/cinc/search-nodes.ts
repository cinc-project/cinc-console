import "server-only";
import { nodeActivity } from "./activity";
import { isCincError } from "./errors";
import { listPolicyGroups, type PolicyGroupSummary } from "./policy-groups";
import { safeGet } from "./safe-get";
import { partialSearch, searchTotal } from "./search";
import { fetchSigning } from "./signing-activity";
import { queryOf, statusesOf, type NodeSearch, type SearchStatus } from "@/lib/node-query";

/** One search result, with everything the table and the CSV show. */
export type FoundNode = {
  name: string;
  status: SearchStatus;
  environment: string | null;
  policyGroup: string | null;
  policyName: string | null;
  revision: string | null;
  /** No run list and no policy, so its runs do nothing. */
  emptyRunList: boolean;
  ip: string | null;
  platform: string | null;
  platformVersion: string | null;
  clientVersion: string | null;
  /** Unix seconds. */
  ohaiTime: number | null;
  /** Unix ms. */
  lastContact: number | null;
};

const KEYS: Record<string, string[]> = {
  name: ["name"],
  environment: ["chef_environment"],
  policy_group: ["policy_group"],
  policy_name: ["policy_name"],
  policy_revision: ["policy_revision"],
  run_list: ["run_list"],
  ip: ["ipaddress"],
  platform: ["platform"],
  platform_version: ["platform_version"],
  client_version: ["chef_packages", "chef", "version"],
  ohai_time: ["ohai_time"],
};

function text(v: unknown): string | null {
  return typeof v === "string" && v !== "" ? v : null;
}

/** `group\npolicy` → the pinned revision. */
function pinsOf(groups: PolicyGroupSummary[]): Map<string, string> {
  return new Map(
    groups.flatMap((g) =>
      g.policies.map((p): [string, string] => [`${g.name}\n${p.policy}`, p.revision]),
    ),
  );
}

export type NodeSearchResult =
  /** `total` is every node in the org, matching or not. */
  | { nodes: FoundNode[]; total: number | null }
  /** The server couldn't parse the query. */
  | { invalid: true }
  | { error: string };

/**
 * Search nodes and give each a status. The server knows nothing of status, so
 * a status filter narrows what the search returned.
 */
export async function searchNodes(
  user: string,
  org: string,
  search: NodeSearch,
  nowMs: number,
): Promise<NodeSearchResult> {
  const query = queryOf(search);
  const [found, total, groups, signing] = await Promise.all([
    safeGet(async () => {
      try {
        return await partialSearch<Record<string, unknown>>(user, org, "node", KEYS, query);
      } catch (e) {
        if (isCincError(e) && e.status === 400) return null;
        throw e;
      }
    }),
    query === "*:*" ? null : safeGet(() => searchTotal(user, org, "node", "*:*")),
    // Without the pins no node reads as behind; the rest still works.
    safeGet(() => listPolicyGroups(user, org)),
    fetchSigning(user, org, nowMs),
  ]);
  if ("error" in found) return found;
  if (found.data === null) return { invalid: true };

  const pins = pinsOf("data" in groups ? groups.data : []);
  const nodes = found.data
    .filter((r) => text(r.name) !== null)
    .map((r): FoundNode => {
      const name = String(r.name);
      const ohaiTime = typeof r.ohai_time === "number" ? r.ohai_time : null;
      const policyGroup = text(r.policy_group);
      const policyName = text(r.policy_name);
      const revision = text(r.policy_revision);
      const activity = nodeActivity({ name, ohaiTime }, signing, nowMs);
      const pin = pins.get(`${policyGroup}\n${policyName}`);
      return {
        name,
        status: activity !== "ok" ? activity : pin && pin !== revision ? "behind" : "ok",
        environment: text(r.environment),
        policyGroup,
        policyName,
        revision,
        emptyRunList: !policyName && Array.isArray(r.run_list) && r.run_list.length === 0,
        ip: text(r.ip),
        platform: text(r.platform),
        platformVersion: text(r.platform_version),
        clientVersion: text(r.client_version),
        ohaiTime,
        lastContact: signing?.clients.get(name)?.lastSigned ?? null,
      };
    });
  const statuses = statusesOf(search);
  return {
    nodes: statuses.length ? nodes.filter((n) => statuses.includes(n.status)) : nodes,
    total: total === null ? nodes.length : "data" in total ? total.data : null,
  };
}

const COLUMNS: [string, (n: FoundNode) => string | null][] = [
  ["name", (n) => n.name],
  ["status", (n) => n.status],
  ["environment", (n) => n.environment],
  ["policy_group", (n) => n.policyGroup],
  ["policy", (n) => n.policyName],
  ["policy_revision", (n) => n.revision],
  ["ip_address", (n) => n.ip],
  ["platform", (n) => n.platform],
  ["platform_version", (n) => n.platformVersion],
  ["client_version", (n) => n.clientVersion],
  ["last_check_in", (n) => iso(n.ohaiTime === null ? null : n.ohaiTime * 1000)],
  ["last_contact", (n) => iso(n.lastContact)],
];

function iso(ms: number | null): string | null {
  if (ms === null) return null;
  const d = new Date(ms);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/**
 * One CSV field. Nodes write their own attributes, and a spreadsheet runs a
 * cell that starts like a formula, so those get a leading apostrophe.
 */
function field(value: string | null): string {
  const v = value ?? "";
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** RFC 4180, with a header row. */
export function nodesCsv(nodes: FoundNode[]): string {
  const sorted = [...nodes].sort((a, b) => a.name.localeCompare(b.name));
  return [
    COLUMNS.map(([name]) => name).join(","),
    ...sorted.map((n) => COLUMNS.map(([, value]) => field(value(n))).join(",")),
  ]
    .map((line) => `${line}\r\n`)
    .join("");
}
