"use client";

import { NoNodes } from "@/components/node-search/no-nodes";
import { PlatformBreakdown } from "@/components/platform-breakdown";
import { Activity, AlertTriangle, CircleSlash, History, Unplug, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { SortableTh } from "@/components/ui/sortable";
import { useSort } from "@/components/ui/use-sort";
import {
  applyDir,
  byNumber,
  byString,
  nullsLast,
  type SortState,
} from "@/lib/sort";
import {
  compareVersions,
  type FleetSnapshot,
  type FleetStats,
  type NodeSummary,
} from "@/lib/cinc/fleet";
import { relativeAgo } from "@/lib/time";
import { PlatformIcon } from "@/components/platform/platform-icon";
import { platformLabel } from "@/lib/platform-name";
import { CheckInHistogram } from "@/components/fleet-histogram";
import { TILE_BOX, TILE_GRID, TILE_GRID_5, TileBody } from "@/components/fleet-skeleton";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/details/primitives";
import { SortSelect, type SortOption } from "@/components/ui/sort-select";
import {
  IconWarning,
} from "@/components/ui/icons";

/** Which stat tile is the active filter for the node list, if any. */
type Filter = "recent" | "failing" | "missing" | "unconfigured" | "outdated" | null;

// The node list refreshes every 10s so it stays live. The boom-stat tiles up
// top refresh on a calmer 60s cadence — the counts move slowly and the constant
// re-render is distracting. Both are fed by the same snapshot poll (no extra
// fetch): every poll updates the list, and the tiles are re-snapshotted from the
// freshest data once a minute. First paint is handled by streaming (see
// app/orgs/[org]/page.tsx), not by polling fast.
const LIST_POLL_MS = 10_000;
const STATS_REFRESH_MS = 60_000;
/** Cap the rendered list so a huge fleet can't bloat the DOM; the count note is honest about it. */
const MAX_ROWS = 200;

/** Sortable columns of the node table. */
const SORT_KEYS = [
  "node",
  "status",
  "lastSeen",
  "contact",
  "env",
  "platform",
  "client",
] as const;
/** Default order matches the server's snapshot: most recently seen first. */
const DEFAULT_SORT: SortState = { key: "lastSeen", dir: "desc" };

/** The phone sort picker's choices (no column headers to tap there). */
const MOBILE_SORTS: SortOption[] = [
  { label: "Last check-in, newest", sort: DEFAULT_SORT },
  { label: "Last check-in, oldest", sort: { key: "lastSeen", dir: "asc" } },
  { label: "Status, worst first", sort: { key: "status", dir: "asc" } },
  { label: "Name, A–Z", sort: { key: "node", dir: "asc" } },
  { label: "Environment, A–Z", sort: { key: "env", dir: "asc" } },
  { label: "Client, oldest first", sort: { key: "client", dir: "asc" } },
];

const isOutdated = (n: NodeSummary) =>
  n.clientStatus === "eol" || n.clientStatus === "major-behind";

/**
 * Severity for sorting the Status column: ascending surfaces the nodes that
 * need attention first — missing, then unconfigured, then outdated, then
 * healthy. Within a tier, a node with more problems sorts first.
 */
function statusRank(n: NodeSummary): number {
  const tier = n.missing || n.failing ? 0 : n.unconfigured ? 1 : isOutdated(n) ? 2 : 3;
  const problems = statusChips(n).length;
  return tier * 10 - problems;
}

/** Order nodes by the chosen column; "never seen" / "unknown version" pin last. */
function sortNodes(nodes: NodeSummary[], sort: SortState): NodeSummary[] {
  const { key, dir } = sort;
  const cmp = (a: NodeSummary, b: NodeSummary): number => {
    switch (key) {
      case "node":
        return applyDir(byString(a.name, b.name), dir);
      case "status":
        return applyDir(byNumber(statusRank(a), statusRank(b)), dir);
      case "lastSeen":
        return nullsLast<number>((x, y) => applyDir(byNumber(x, y), dir))(
          a.lastCheckIn,
          b.lastCheckIn,
        );
      case "contact":
        return nullsLast<number>((x, y) => applyDir(byNumber(x, y), dir))(
          a.lastContact,
          b.lastContact,
        );
      case "env":
        return nullsLast<string>((x, y) => applyDir(byString(x, y), dir))(
          a.environment,
          b.environment,
        );
      case "platform":
        return nullsLast<string>((x, y) => applyDir(byString(x, y), dir))(
          platformText(a),
          platformText(b),
        );
      case "client":
        return nullsLast<string>((x, y) => applyDir(compareVersions(x, y), dir))(
          a.chefVersion,
          b.chefVersion,
        );
      default:
        return 0;
    }
  };
  return [...nodes].sort(cmp);
}

export function FleetDashboard({
  org,
  initial,
  initialError,
}: {
  org: string;
  initial: FleetSnapshot | null;
  initialError: string | null;
}) {
  const router = useRouter();
  const [snapshot, setSnapshot] = useState<FleetSnapshot | null>(initial);
  // The tiles read from their own `stats` state, refreshed on a slower cadence
  // than the list. `latestStats` always holds the freshest poll's stats so the
  // 60s timer can promote them without depending on a stale render closure.
  const [stats, setStats] = useState<FleetStats | undefined>(initial?.stats);
  const latestStats = useRef<FleetStats | undefined>(initial?.stats);
  const [error, setError] = useState<string | null>(initialError);
  const [filter, setFilter] = useState<Filter>(null);
  const [fetchedAt, setFetchedAt] = useState<number>(
    initial?.generatedAt ?? 0,
  );
  const [now, setNow] = useState<number>(initial?.generatedAt ?? 0);
  const [refreshing, setRefreshing] = useState(false);
  const inFlight = useRef(false);

  // Poll the fleet snapshot every LIST_POLL_MS to keep the node list live. We
  // keep the last good snapshot on a transient failure rather than blanking the
  // dashboard.
  useEffect(() => {
    let active = true;

    async function poll() {
      if (inFlight.current) return; // don't stack requests if one is slow
      inFlight.current = true;
      setRefreshing(true);
      try {
        const res = await fetch(`/orgs/${encodeURIComponent(org)}/fleet`, { cache: "no-store" });
        if (!active) return;
        if (res.status === 401) {
          router.push("/login");
          return;
        }
        const json = await res.json();
        if (!active) return;
        if (json && typeof json === "object" && "error" in json) {
          setError(explainError(String(json.error)));
        } else {
          const t = Date.now();
          const next = json as FleetSnapshot;
          setSnapshot(next);
          latestStats.current = next.stats;
          // Seed the tiles on the first data we ever get (e.g. SSR failed and
          // this is the recovery poll); thereafter the 60s timer owns them.
          setStats((cur) => cur ?? next.stats);
          setError(null);
          setFetchedAt(t);
          setNow(t);
        }
      } catch {
        if (active) setError("Couldn't reach the Cinc server — retrying.");
      } finally {
        if (active) setRefreshing(false);
        inFlight.current = false;
      }
    }

    // SSR gave us the first snapshot; only fetch immediately if it failed.
    // `poll` is async; wrap so its promise is explicitly fire-and-forget (and
    // we never hand setInterval a bare identifier).
    if (!initial) void poll();
    const id = setInterval(() => void poll(), LIST_POLL_MS);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [org, initial, router]);

  // Promote the freshest stats into the tiles once a minute, decoupled from the
  // 10s list poll so the boom numbers don't flicker every few seconds.
  useEffect(() => {
    const id = setInterval(() => {
      if (latestStats.current) setStats(latestStats.current);
    }, STATS_REFRESH_MS);
    return () => clearInterval(id);
  }, []);

  // Tick once a second so the "updated Ns ago" / "Xh ago" labels stay live.
  // `now` starts from the SSR snapshot time (stable, no hydration mismatch) and
  // only advances here in the interval callback.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const { sort, setSort, replaceSort } = useSort("sort", DEFAULT_SORT, SORT_KEYS);
  // `stats` (tiles) is the slow-cadence state above; `nodes` (list) tracks the
  // 10s snapshot directly.
  const nodes = snapshot?.nodes ?? [];
  const shown = sortNodes(filterNodes(nodes, filter), sort);
  const capped = shown.slice(0, MAX_ROWS);

  // The nodes list, not the tiles, decides the columns: it's the fresher of the
  // two. Once filtered to nodes that need someone, contact matters more than
  // what they run.
  const contact = snapshot !== null && snapshot.stats.failing !== null;
  const showContact = contact && (filter === "failing" || filter === "missing");

  const toggle = (f: Exclude<Filter, null>) =>
    setFilter((cur) => (cur === f ? null : f));

  if (snapshot?.nodes.length === 0 && !error) {
    const base = `/orgs/${encodeURIComponent(org)}/nodes`;
    return <NoNodes header={false} createHref={`${base}/new`} bootstrapHref={`${base}/bootstrap`} />;
  }

  return (
    <div className="space-y-4">
      {/* Stat tiles — each filters the node list below */}
      <div className={stats && stats.failing !== null ? TILE_GRID_5 : TILE_GRID}>
        <StatTile
          label="Checked in"
          icon={Activity}
          help={stats ? `Of ${stats.total}, in the last hour` : "…"}
          count={stats?.recent}
          tone="success"
          active={filter === "recent"}
          onClick={() => toggle("recent")}
        />
        {stats && stats.failing !== null && (
          <StatTile
            label="Runs likely failing"
            icon={AlertTriangle}
            help="Contacting the server, not finishing"
            count={stats.failing}
            tone="warn"
            active={filter === "failing"}
            onClick={() => toggle("failing")}
          />
        )}
        <StatTile
          label={stats?.offline ? "Offline" : "Missing"}
          icon={Unplug}
          help={<MissingHelp stats={stats} />}
          count={stats?.missing}
          tone="danger"
          active={filter === "missing"}
          onClick={() => toggle("missing")}
        />
        <StatTile
          label="Unconfigured"
          icon={CircleSlash}
          help={<UnconfiguredHelp stats={stats} />}
          count={stats?.unconfigured}
          tone="warn"
          active={filter === "unconfigured"}
          onClick={() => toggle("unconfigured")}
        />
        <StatTile
          label="Outdated clients"
          icon={History}
          help={<OutdatedHelp stats={stats} />}
          count={stats?.outdated}
          tone={outdatedTone(stats)}
          active={filter === "outdated"}
          onClick={() => toggle("outdated")}
        />
      </div>

      {stats && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,3fr)]">
          <CheckInHistogram counts={stats.checkIns} />
          <PlatformBreakdown nodes={nodes} />
        </div>
      )}

      {/* Live status line + errors */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="text-muted">
          {/* Only the counts are a live region. The "updated Ns ago" text ages
              by itself, so inside it a screen reader would never stop talking. */}
          <span role="status">
            {stats ? `${stats.total} nodes total` : "Loading fleet…"}
            {filter && (
              <span className="sr-only">
                {`, ${shown.length} in ${filterHeading(filter, stats?.offline)}`}
              </span>
            )}
          </span>
          {fetchedAt > 0 && (
            <span className="text-muted">
              {" · updated "}
              {relativeAgo(now - fetchedAt)}
              {refreshing && (
                <span
                  aria-hidden="true"
                  className="ml-1 inline-block motion-safe:animate-pulse"
                >
                  ↻
                </span>
              )}
            </span>
          )}
        </p>
        {error && (
          <p
            role="alert"
            className="flex items-center gap-1.5 text-danger"
          >
            <IconWarning />
            {error}
          </p>
        )}
      </div>

      {/* Node list */}
      <Card flush className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <h2 className="text-base font-semibold text-text">
              {filter ? filterHeading(filter, stats?.offline) : "Nodes"}
              <span className="ml-1.5 text-muted">{shown.length}</span>
            </h2>
            {filter === "failing" && (
              <p className="text-sm text-muted">
                These nodes reached the server well after their last successful run.
              </p>
            )}
          </div>
          {filter && (
            <Button variant="link" onClick={() => setFilter(null)}>
              Clear filter
            </Button>
          )}
          <SortSelect
            options={MOBILE_SORTS}
            value={sort}
            onChange={replaceSort}
            className="w-full sm:hidden"
          />
        </div>

        {capped.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted">
            {snapshot ? "No nodes match." : "Loading…"}
          </p>
        ) : (
          <div className="overflow-hidden rounded-md border border-border">
            {/* Phones: one card per node. From sm up: the sortable table. Both
                render; CSS shows one, so there's no layout flash on hydration. */}
            <ul aria-label="Fleet nodes" className="divide-y divide-border sm:hidden">
              {capped.map((n) => (
                <NodeCard key={n.name} org={org} node={n} now={now} />
              ))}
            </ul>
            <div className="relative hidden overflow-x-auto sm:block">
              <table className="w-full text-sm">
                <caption className="sr-only">
                  Fleet nodes; use the column headers to sort
                </caption>
                <thead>
                  <tr className="border-b border-border text-left text-muted">
                    <SortableTh
                      label="Node"
                      sortKey="node"
                      sort={sort}
                      onSort={setSort}
                    />
                    <SortableTh
                      label="Status"
                      sortKey="status"
                      sort={sort}
                      onSort={setSort}
                    />
                    <SortableTh
                      label="Last check-in"
                      sortKey="lastSeen"
                      sort={sort}
                      onSort={setSort}
                    />
                    {showContact && (
                      <SortableTh
                        label="Last contact"
                        sortKey="contact"
                        sort={sort}
                        onSort={setSort}
                      />
                    )}
                    <SortableTh
                      label="Environment"
                      sortKey="env"
                      sort={sort}
                      onSort={setSort}
                    />
                    {!showContact && (
                      <>
                        <SortableTh
                          label="Platform"
                          sortKey="platform"
                          sort={sort}
                          onSort={setSort}
                        />
                        <SortableTh
                          label="Client"
                          sortKey="client"
                          sort={sort}
                          onSort={setSort}
                        />
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {capped.map((n) => (
                    <NodeRow key={n.name} org={org} node={n} now={now} showContact={showContact} />
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {shown.length > MAX_ROWS && (
          <p className="text-xs text-muted">
            Showing the first {MAX_ROWS} of {shown.length}. Use a stat tile to
            narrow the list.
          </p>
        )}
      </Card>
    </div>
  );
}

function NodeRow({
  org,
  node,
  now,
  showContact,
}: {
  org: string;
  node: NodeSummary;
  now: number;
  showContact: boolean;
}) {
  return (
    <tr className="border-b border-border last:border-0 hover:bg-surface-2">
      <td className="px-4 py-2.5">
        <a
          href={`/orgs/${encodeURIComponent(org)}/nodes/${encodeURIComponent(node.name)}`}
          className="font-mono text-link hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link"
        >
          {node.name}
        </a>
      </td>
      <td className="px-4 py-2.5">
        <StatusChips node={node} />
      </td>
      <td className="whitespace-nowrap px-4 py-2.5">
        {node.lastCheckIn === null
          ? "Never"
          : relativeAgo(now - node.lastCheckIn * 1000)}
      </td>
      {showContact && (
        <td
          className={cn(
            "whitespace-nowrap px-4 py-2.5",
            node.failing ? "text-success" : "text-muted",
          )}
        >
          {node.lastContact === null ? "Not heard from" : relativeAgo(now - node.lastContact)}
        </td>
      )}
      <td className="px-4 py-2.5">
        {node.environment ?? "—"}
      </td>
      {!showContact && (
        <>
          <td className="px-4 py-2.5">
            {node.platform === null ? (
              "—"
            ) : (
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span aria-hidden="true">
                  <PlatformIcon platform={node.platform} />
                </span>
                {platformText(node)}
              </span>
            )}
          </td>
          <td className="px-4 py-2.5 tabular-nums text-muted">
            {node.chefVersion ?? "—"}
          </td>
        </>
      )}
    </tr>
  );
}

/** Phone layout for one node: name + last check-in, status chips, details. */
function NodeCard({
  org,
  node,
  now,
}: {
  org: string;
  node: NodeSummary;
  now: number;
}) {
  const details = [node.environment, platformText(node), node.chefVersion]
    .filter(Boolean)
    .join(" · ");
  return (
    <li className="space-y-1.5 px-4 py-3">
      <div className="flex items-baseline justify-between gap-3">
        <a
          href={`/orgs/${encodeURIComponent(org)}/nodes/${encodeURIComponent(node.name)}`}
          className="min-w-0 break-all font-mono text-sm text-link hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link"
        >
          {node.name}
        </a>
        <span className="shrink-0 whitespace-nowrap text-xs text-muted">
          {node.lastCheckIn === null
            ? "Never"
            : relativeAgo(now - node.lastCheckIn * 1000)}
        </span>
      </div>
      <StatusChips node={node} />
      {details && <p className="text-xs text-muted">{details}</p>}
    </li>
  );
}

function StatTile({
  label,
  icon: Icon,
  help,
  count,
  tone,
  active,
  onClick,
}: {
  label: string;
  icon: LucideIcon;
  help: React.ReactNode;
  count: number | undefined;
  tone: "success" | "danger" | "warn" | "link";
  active: boolean;
  onClick: () => void;
}) {
  const toneText = {
    success: "text-success",
    danger: "text-danger",
    warn: "text-warn",
    link: "text-link",
  }[tone];

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        TILE_BOX,
        "transition-colors",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-link",
        active ? "border-link ring-1 ring-link" : "border-border hover:border-muted",
      )}
    >
      <TileBody
        label={label}
        icon={<Icon aria-hidden="true" className={cn("h-4 w-4", count === 0 ? "text-muted" : toneText)} />}
        // Nothing to worry about, so nothing to color.
        tone={count === 0 ? "text-muted-strong" : toneText}
        value={count ?? "—"}
        help={help}
      />
    </button>
  );
}

/** Headline severity for the Outdated tile: EOL beats major-behind beats none. */
function outdatedTone(stats?: FleetStats): "danger" | "warn" | "link" {
  if ((stats?.eol ?? 0) > 0) return "danger";
  if ((stats?.majorBehind ?? 0) > 0) return "warn";
  return "link";
}

/** Tile subtext that calls out the EOL vs major-behind split. */
function OutdatedHelp({ stats }: { stats?: FleetStats }) {
  if (!stats) return <>…</>;
  if (stats.outdated === 0) {
    return (
      <>
        {stats.latestVersion
          ? `All on ${stats.latestVersion}`
          : "All on supported majors"}
      </>
    );
  }
  return (
    <>
      {[
        stats.eol > 0 && `${stats.eol} end-of-life`,
        stats.majorBehind > 0 && `${stats.majorBehind} a major behind`,
      ]
        .filter(Boolean)
        .join(", ")}
    </>
  );
}

/** Missing-tile subtext: the threshold, plus how many have never checked in. */
function MissingHelp({ stats }: { stats?: FleetStats }) {
  if (!stats) return <>…</>;
  if (stats.offline) return <>No contact or check‑in</>;
  return (
    <>
      No check-in in 12 hours
      {stats.never > 0 && ` · ${stats.never} never`}
    </>
  );
}

/** Unconfigured-tile subtext: why — empty run list vs left in _default. */
function UnconfiguredHelp({ stats }: { stats?: FleetStats }) {
  if (!stats) return <>…</>;
  if (stats.unconfigured === 0) return <>Every node has a run list or policy</>;
  const parts = [
    stats.emptyRunList > 0 && `${stats.emptyRunList} no run list`,
    stats.defaultEnv > 0 && `${stats.defaultEnv} in _default`,
  ].filter(Boolean);
  return <>{parts.join(", ")}</>;
}

type Chip = {
  key: string;
  label: string;
  tone: "success" | "danger" | "warn";
};

/**
 * Every problem a node has, one chip each — the same diagnostics the stat
 * tiles count, so a node in a filtered list always shows why it's there.
 */
function statusChips(n: NodeSummary): Chip[] {
  const chips: Chip[] = [];
  if (n.failing) {
    chips.push({ key: "failing", label: "Runs likely failing", tone: "warn" });
  } else if (n.activity === "offline") {
    chips.push({ key: "offline", label: "Offline", tone: "danger" });
  } else if (n.missing) {
    chips.push({
      key: "missing",
      label: n.lastCheckIn === null ? "Never checked in" : "Missing",
      tone: "danger",
    });
  }
  if (n.emptyRunList) {
    chips.push({ key: "runlist", label: "Empty run list", tone: "warn" });
  }
  if (n.defaultEnv) {
    chips.push({ key: "env", label: "_default env", tone: "warn" });
  }
  if (n.clientStatus === "eol") {
    chips.push({ key: "client", label: "EOL client", tone: "danger" });
  } else if (n.clientStatus === "major-behind") {
    chips.push({ key: "client", label: "Client behind", tone: "warn" });
  }
  return chips;
}

/** The words carry the severity; the color only repeats it. */
function StatusChips({ node }: { node: NodeSummary }) {
  const chips = statusChips(node);
  const shown: Chip[] =
    chips.length > 0 ? chips : [{ key: "ok", label: "Healthy", tone: "success" }];
  return (
    <ul className="flex flex-wrap gap-1">
      {shown.map((c) => (
        <li key={c.key} className="whitespace-nowrap">
          <Badge status tone={c.tone}>{c.label}</Badge>
        </li>
      ))}
    </ul>
  );
}

function platformText(n: NodeSummary): string | null {
  return platformLabel(n.platform, n.platformVersion);
}

// --- helpers -------------------------------------------------------------

// Filter by the same independent diagnostic flags the stat tiles count (not the
// snapshot's single-valued `status`), so a node that's both missing and
// unconfigured appears under either tile and the list matches the tile's number.
function filterNodes(nodes: NodeSummary[], filter: Filter): NodeSummary[] {
  if (filter === null) return nodes;
  if (filter === "recent") return nodes.filter((n) => n.recent);
  if (filter === "failing") return nodes.filter((n) => n.failing);
  if (filter === "missing") return nodes.filter((n) => n.missing);
  if (filter === "unconfigured") return nodes.filter((n) => n.unconfigured);
  return nodes.filter(isOutdated);
}

function filterHeading(filter: Exclude<Filter, null>, offline = false): string {
  return {
    recent: "Checked in within the hour",
    failing: "Runs likely failing",
    missing: offline ? "Offline" : "Missing nodes",
    unconfigured: "Unconfigured nodes",
    outdated: "Nodes with outdated clients",
  }[filter];
}

function explainError(error: string): string {
  if (error === "forbidden")
    return "You don't have permission to search nodes in this organization.";
  if (error === "not found") return "This organization has no node index.";
  return "The Cinc server returned an error refreshing the fleet.";
}

