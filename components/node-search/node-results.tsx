"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Pager } from "@/components/ui/pager";
import { SortSelect, type SortOption } from "@/components/ui/sort-select";
import { SortableTh } from "@/components/ui/sortable";
import { useSort } from "@/components/ui/use-sort";
import { platformLabel } from "@/lib/platform-name";
import { SEARCH_STATUSES } from "@/lib/node-query";
import { applyDir, byNumber, byString, nullsLast, type SortState } from "@/lib/sort";
import { relativeAgo } from "@/lib/time";
import type { FoundNode } from "@/lib/cinc/search-nodes";
import { SearchStatusBadge } from "./search-status";

const SORT_KEYS = ["name", "status", "where", "ip", "platform", "lastSeen"] as const;
const DEFAULT_SORT: SortState = { key: "name", dir: "asc" };
const PAGE_SIZE = 50;

/** The phone sort picker's choices (no column headers to tap there). */
const MOBILE_SORTS: SortOption[] = [
  { label: "Name, A–Z", sort: DEFAULT_SORT },
  { label: "Name, Z–A", sort: { key: "name", dir: "desc" } },
  { label: "Status, worst first", sort: { key: "status", dir: "desc" } },
  { label: "Last check-in, newest", sort: { key: "lastSeen", dir: "desc" } },
  { label: "Last check-in, oldest", sort: { key: "lastSeen", dir: "asc" } },
];

/** A policy node is placed by its group, any other by its environment. */
const where = (n: FoundNode) => n.policyGroup ?? n.environment;
const platform = (n: FoundNode) => platformLabel(n.platform, n.platformVersion);
const statusRank = (n: FoundNode) => SEARCH_STATUSES.findIndex((s) => s.value === n.status);

/** 10.0.0.9 before 10.0.0.10; anything that isn't IPv4 falls back to text. */
function byIp(a: string, b: string): number {
  const pad = (ip: string) => ip.replace(/\d+/g, (d) => d.padStart(3, "0"));
  return byString(pad(a), pad(b));
}

function compareBy(a: FoundNode, b: FoundNode, { key, dir }: SortState): number {
  const text = (x: string | null, y: string | null, cmp = byString) =>
    nullsLast<string>((p, q) => applyDir(cmp(p, q), dir))(x, y);
  switch (key) {
    case "status":
      return applyDir(byNumber(statusRank(a), statusRank(b)), dir) || byString(a.name, b.name);
    case "where":
      return text(where(a), where(b)) || byString(a.name, b.name);
    case "ip":
      return text(a.ip, b.ip, byIp);
    case "platform":
      return text(platform(a), platform(b)) || byString(a.name, b.name);
    case "lastSeen":
      return nullsLast<number>((x, y) => applyDir(byNumber(x, y), dir))(a.ohaiTime, b.ohaiTime);
    default:
      return applyDir(byString(a.name, b.name), dir);
  }
}

/** The matching nodes: a sortable, paged table, or cards on a phone. */
export function NodeResults({
  nodes,
  total,
  basePath,
  generatedAt,
  pending = false,
  showCount = true,
}: {
  nodes: FoundNode[];
  /** Every node in the org; null when it couldn't be counted. */
  total: number | null;
  basePath: string;
  /** Unix ms of the search: seeds the relative clock, so SSR and hydration agree. */
  generatedAt: number;
  pending?: boolean;
  /** Off when these aren't the results of the search on screen. */
  showCount?: boolean;
}) {
  const [page, setPage] = useState(0);
  const { sort, setSort, replaceSort } = useSort("sort", DEFAULT_SORT, SORT_KEYS);
  const [now, setNow] = useState(generatedAt);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const sorted = useMemo(
    () => [...nodes].sort((a, b) => compareBy(a, b, sort)),
    [nodes, sort],
  );
  const current = Math.min(page, Math.max(0, Math.ceil(sorted.length / PAGE_SIZE) - 1));
  const visible = sorted.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);
  const checkIn = (n: FoundNode) =>
    n.ohaiTime === null ? "Never" : relativeAgo(now - n.ohaiTime * 1000);
  const href = (n: FoundNode) => `${basePath}/${encodeURIComponent(n.name)}`;

  return (
    <div className="space-y-3" aria-busy={pending}>
      {showCount && (
        <p role="status" className="text-sm text-muted">
          {total === null
            ? `${nodes.length} node${nodes.length === 1 ? "" : "s"}`
            : `${nodes.length} of ${total} node${total === 1 ? "" : "s"}`}
        </p>
      )}
      <SortSelect
        options={MOBILE_SORTS}
        value={sort}
        onChange={replaceSort}
        className="sm:hidden"
      />
      <div className="overflow-hidden rounded-md border border-border">
        {nodes.length === 0 ? (
          <p className="p-4 text-sm text-muted">No nodes match.</p>
        ) : (
          <>
            <ul aria-label="Nodes" className="divide-y divide-border sm:hidden">
              {visible.map((n) => (
                <li key={n.name} className="space-y-1 px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-x-3">
                    <Link href={href(n)} className="break-all font-mono text-sm text-link">
                      {n.name}
                    </Link>
                    <SearchStatusBadge status={n.status} />
                  </div>
                  <p className="text-xs text-muted">
                    {[where(n), n.ip, platform(n), checkIn(n)].filter(Boolean).join(" · ")}
                  </p>
                </li>
              ))}
            </ul>
            <div className="relative hidden overflow-x-auto sm:block">
              <table className="w-full text-sm">
                <caption className="sr-only">Nodes; use the column headers to sort</caption>
                <thead>
                  <tr className="border-b border-border text-left text-muted">
                    <SortableTh label="Node" sortKey="name" sort={sort} onSort={setSort} />
                    <SortableTh label="Status" sortKey="status" sort={sort} onSort={setSort} />
                    <SortableTh
                      label="Policy group or environment"
                      sortKey="where"
                      sort={sort}
                      onSort={setSort}
                    />
                    <SortableTh label="IP address" sortKey="ip" sort={sort} onSort={setSort} />
                    <SortableTh label="Platform" sortKey="platform" sort={sort} onSort={setSort} />
                    <SortableTh
                      label="Last check-in"
                      sortKey="lastSeen"
                      sort={sort}
                      onSort={setSort}
                    />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {visible.map((n) => (
                    <tr key={n.name} className="hover:bg-surface-2">
                      <td className="px-4 py-2.5">
                        <Link href={href(n)} className="font-mono text-link hover:underline">
                          {n.name}
                        </Link>
                      </td>
                      <td className="px-4 py-2.5">
                        <SearchStatusBadge status={n.status} />
                      </td>
                      <td className="px-4 py-2.5">{where(n) ?? "—"}</td>
                      <td className="px-4 py-2.5 font-mono">{n.ip ?? "—"}</td>
                      <td className="whitespace-nowrap px-4 py-2.5">{platform(n) ?? "—"}</td>
                      <td className="whitespace-nowrap px-4 py-2.5">{checkIn(n)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
      {sorted.length > PAGE_SIZE && (
        <Pager
          page={current}
          pageSize={PAGE_SIZE}
          shown={sorted.length}
          total={sorted.length}
          onPage={setPage}
        />
      )}
    </div>
  );
}
