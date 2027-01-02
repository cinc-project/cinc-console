// Pure: the node search's filters, their URL form, and the search query they
// make. Shared by the page, the CSV route and the client component.

/** Backslash-escape search syntax, so a value matches itself as one term. */
export function escapeTerm(value: string): string {
  return value.replace(/[+\-&|!(){}[\]^"~*?:\\/\s]/g, "\\$&");
}

export const FILTER_FIELDS = [
  { key: "environment", label: "Environment", hint: "" },
  { key: "policy_group", label: "Policy group", hint: "" },
  { key: "policy", label: "Policy", hint: "" },
  { key: "role", label: "Role", hint: "In the run list, directly or through another role." },
  { key: "recipe", label: "Recipe", hint: "For example nginx or nginx::ssl." },
  { key: "tag", label: "Tag", hint: "" },
  { key: "platform", label: "Platform", hint: "A platform, with a version if you like: ubuntu 22.04." },
  {
    key: "cookbook",
    label: "Cookbook version",
    hint: "A cookbook from the last run, with a version if you like: nginx 12.4.1.",
  },
  { key: "client", label: "Client version", hint: "A version or the start of one: 19 or 19.3.15." },
  { key: "status", label: "Status", hint: "" },
  {
    key: "attribute",
    label: "Any attribute…",
    hint: "A path and a value: kernel.release=5.15*. * stands for any text.",
  },
] as const;

export type FilterKey = (typeof FILTER_FIELDS)[number]["key"];
export type NodeFilter = { key: FilterKey; value: string };

export const SEARCH_STATUSES = [
  { value: "ok", label: "Healthy" },
  { value: "behind", label: "Behind" },
  { value: "failing", label: "Runs likely failing" },
  { value: "offline", label: "Offline" },
  { value: "missing", label: "Missing" },
] as const;
export type SearchStatus = (typeof SEARCH_STATUSES)[number]["value"];

/** How a chip names its field; the menu's label is a little longer for some. */
export function chipLabel(key: FilterKey): string {
  if (key === "cookbook") return "Cookbook";
  if (key === "client") return "Client";
  if (key === "attribute") return "Attribute";
  return FILTER_FIELDS.find((f) => f.key === key)?.label ?? key;
}

export function chipValue(f: NodeFilter): string {
  return f.key === "status"
    ? (SEARCH_STATUSES.find((s) => s.value === f.value)?.label ?? f.value)
    : f.value;
}

const MAX_VALUE = 200;
const ATTRIBUTE = /^([^=\s]+?)\s*=\s*(.+)$/;

/** Why a value can't be used for a field, or null. */
export function filterError(key: FilterKey, raw: string): string | null {
  const value = raw.trim();
  if (!value) return "Enter a value.";
  if (value.length > MAX_VALUE) return `Use at most ${MAX_VALUE} characters.`;
  if (key === "attribute" && !ATTRIBUTE.test(value))
    return "Write it as path=value, like kernel.release=5.15*.";
  if (key === "client" && !/^\d+(\.\d+)*$/.test(value)) return "Use a version, like 19 or 19.3.15.";
  if (key === "status" && !SEARCH_STATUSES.some((s) => s.value === value))
    return "Choose a status.";
  return null;
}

/** "nginx 12.4.1" → ["nginx", "12.4.1"]; the version is optional. */
function nameAndVersion(value: string): [string, string | null] {
  const [name, ...rest] = value.trim().split(/\s+/);
  return [name, rest.length ? rest.join(" ") : null];
}

/** A version, or the start of one: "19" matches 19.x but not 190. */
function versionTerm(field: string, version: string): string {
  const term = `${field}:${escapeTerm(version)}`;
  return version.split(".").length >= 3 ? term : `(${term} OR ${field}:${escapeTerm(version)}.*)`;
}

/** Escape everything but `*` and `?`, which stay wildcards. */
function pattern(value: string): string {
  return value.replace(/[+\-&|!(){}[\]^"~:\\/\s]/g, "\\$&");
}

function term({ key, value }: NodeFilter): string | null {
  const v = escapeTerm(value.trim());
  switch (key) {
    case "environment":
      return `chef_environment:${v}`;
    case "policy_group":
      return `policy_group:${v}`;
    case "policy":
      return `policy_name:${v}`;
    // `role`/`recipe` come from the run list as written; `roles`/`recipes` are
    // what the last run expanded it to.
    case "role":
      return `(role:${v} OR roles:${v})`;
    case "recipe":
      return `(recipe:${v} OR recipes:${v})`;
    case "tag":
      return `tags:${v}`;
    case "platform": {
      const [name, version] = nameAndVersion(value);
      const platform = `platform:${escapeTerm(name.toLowerCase())}`;
      return version
        ? `(${platform} AND platform_version:${escapeTerm(version)})`
        : platform;
    }
    case "cookbook": {
      const [name, version] = nameAndVersion(value);
      const field = `cookbooks_${escapeTerm(name)}_version`;
      return version ? `${field}:${escapeTerm(version)}` : `${field}:*`;
    }
    case "client":
      return versionTerm("chef_packages_chef_version", value.trim());
    case "attribute": {
      const m = ATTRIBUTE.exec(value.trim());
      if (!m) return null;
      const field = m[1].split(".").map(escapeTerm).join("_");
      return `${field}:${pattern(m[2])}`;
    }
    // Worked out by the console after the search; see search-nodes.ts.
    case "status":
      return null;
  }
}

/** A node has one of each of these, so two such filters mean either. */
const SINGLE: ReadonlySet<FilterKey> = new Set([
  "environment",
  "policy_group",
  "policy",
  "platform",
  "client",
]);

export type NodeSearch = {
  /** Part of a name or IP address. */
  text: string;
  filters: NodeFilter[];
  /** Raw search syntax; null while using filters. */
  query: string | null;
};

/** The search query for a name box and filters, `*:*` for none. */
export function buildQuery(text: string, filters: NodeFilter[]): string {
  const clauses: string[] = [];
  const t = text.trim();
  if (t) {
    const part = `*${escapeTerm(t)}*`;
    clauses.push(`(name:${part} OR ipaddress:${part})`);
  }
  const either = new Map<FilterKey, string[]>();
  for (const f of filters) {
    const q = term(f);
    if (q === null) continue;
    if (SINGLE.has(f.key)) either.set(f.key, [...(either.get(f.key) ?? []), q]);
    else clauses.push(q);
  }
  for (const terms of either.values()) {
    clauses.push(terms.length === 1 ? terms[0] : `(${terms.join(" OR ")})`);
  }
  return clauses.length ? clauses.join(" AND ") : "*:*";
}

/** The query a search sends. A blank query box means every node. */
export function queryOf(search: NodeSearch): string {
  return search.query === null
    ? buildQuery(search.text, search.filters)
    : search.query.trim() || "*:*";
}

export function statusesOf(search: NodeSearch): SearchStatus[] {
  return search.filters
    .filter((f) => f.key === "status")
    .map((f) => f.value as SearchStatus);
}

type Params = Record<string, string | string[] | undefined>;

const MAX_QUERY = 2000;
const MAX_FILTERS = 20;

/** Read a search from URL parameters, dropping anything that isn't valid. */
export function parseSearch(params: Params): NodeSearch {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const raw = params.f === undefined ? [] : Array.isArray(params.f) ? params.f : [params.f];
  const filters: NodeFilter[] = [];
  for (const entry of raw.slice(0, MAX_FILTERS)) {
    const at = entry.indexOf(":");
    const key = FILTER_FIELDS.find((f) => f.key === entry.slice(0, at))?.key;
    const value = entry.slice(at + 1).trim();
    if (at < 0 || !key || filterError(key, value)) continue;
    if (!filters.some((f) => f.key === key && f.value === value)) filters.push({ key, value });
  }
  const query = params.query === undefined ? null : one(params.query).slice(0, MAX_QUERY);
  return {
    text: query === null ? one(params.name).slice(0, MAX_VALUE) : "",
    // A query replaces every filter but status, which it has no words for.
    filters: query === null ? filters : filters.filter((f) => f.key === "status"),
    query,
  };
}

/** The same search as URL parameters, "" for every node. */
export function searchParamsOf(search: NodeSearch): string {
  const q = new URLSearchParams();
  if (search.query !== null) q.set("query", search.query);
  else if (search.text.trim()) q.set("name", search.text.trim());
  for (const f of search.filters) q.append("f", `${f.key}:${f.value}`);
  return q.toString();
}
