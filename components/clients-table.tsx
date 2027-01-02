"use client";

import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/details/primitives";
import { Button, buttonClass } from "@/components/ui/button";
import { Cell, DataTable } from "@/components/ui/data-table";
import { SearchInput } from "@/components/ui/search-input";
import { PageHeader } from "@/components/ui/page-header";
import { Pager } from "@/components/ui/pager";
import { Section } from "@/components/ui/section";
import { relativeAgo } from "@/lib/time";

export type ClientRow = {
  name: string;
  /** Unix ms of its last signed request; null if none since the server started. */
  lastContact: number | null;
  signsWith: "SHA-1" | "SHA-256" | null;
};

const PAGE_SIZE = 50;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** UTC, so the server and the browser render the same day. */
function monthDay(ms: number): string {
  const d = new Date(ms);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

/** SHA-1 first (they need work), then SHA-256, then unknown; recent contact first. */
function order(a: ClientRow, b: ClientRow): number {
  const rank = (c: ClientRow) => (c.signsWith === "SHA-1" ? 0 : c.signsWith ? 1 : 2);
  return (
    rank(a) - rank(b) ||
    (b.lastContact ?? 0) - (a.lastContact ?? 0) ||
    a.name.localeCompare(b.name)
  );
}

/**
 * The org's clients with how each last signed a request, for finding the ones
 * that would break if the server stopped taking SHA-1.
 */
export function ClientsTable({
  basePath,
  clients,
  since,
  now,
}: {
  basePath: string;
  clients: ClientRow[];
  /** When the server started recording, unix ms. */
  since: number;
  now: number;
}) {
  const [q, setQ] = useState("");
  const [sha1Only, setSha1Only] = useState(false);
  const [page, setPage] = useState(0);

  const sha1 = clients.filter((c) => c.signsWith === "SHA-1").length;
  const silent = clients.filter((c) => c.lastContact === null).length;
  const shown = useMemo(() => {
    const needle = q.toLowerCase();
    return clients
      .filter((c) => c.name.toLowerCase().includes(needle))
      .filter((c) => !sha1Only || c.signsWith === "SHA-1")
      .sort(order);
  }, [clients, q, sha1Only]);
  const current = Math.min(page, Math.max(0, Math.ceil(shown.length / PAGE_SIZE) - 1));
  const visible = shown.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);

  return (
    <div className="space-y-4">
      <PageHeader
        kind="clients"
        title="Clients"
        description="API identities. Every node signs its requests as one."
        actions={
          <Link href={`${basePath}/new`} className={buttonClass()}>
            <Plus aria-hidden="true" className="h-4 w-4" />
            New client
          </Link>
        }
      />
      <SearchInput
        aria-label="Filter clients"
        placeholder="Filter clients…"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setPage(0);
        }}
        className="max-w-xs"
      />
      <Section
        title="Request signing"
        description={
          <>
            {sha1 === 0
              ? "No client signs with SHA-1."
              : `${sha1} of ${clients.length} client${clients.length === 1 ? "" : "s"} still sign${sha1 === 1 ? "s" : ""} with SHA-1.`}
            {silent > 0 &&
              ` ${silent} ${silent === 1 ? "hasn’t" : "haven’t"} been heard from since the server started on ${monthDay(since)}.`}
          </>
        }
        action={
          (sha1 > 0 || sha1Only) && (
            <Button
              variant="secondary"
              aria-pressed={sha1Only}
              onClick={() => {
                setSha1Only(!sha1Only);
                setPage(0);
              }}
              className="aria-pressed:border-link"
            >
              Show SHA-1 only
            </Button>
          )
        }
      >
        {visible.length === 0 ? (
          <p className="text-sm text-muted">No clients match.</p>
        ) : (
          <DataTable
            caption="Clients"
            columns={[
              { label: "Client", className: "w-2/5" },
              { label: "Last contact", className: "w-[30%]" },
              { label: "Signs with" },
            ]}
          >
            {visible.map((c) => (
              <tr key={c.name}>
                <Cell header mono>
                  <Link
                    href={`${basePath}/${encodeURIComponent(c.name)}`}
                    className="break-all text-link hover:underline"
                  >
                    {c.name}
                  </Link>
                </Cell>
                <Cell>{c.lastContact === null ? "Not heard from" : relativeAgo(now - c.lastContact)}</Cell>
                <Cell>
                  {c.signsWith ? (
                    <Badge status tone={c.signsWith === "SHA-1" ? "warn" : "success"}>{c.signsWith}</Badge>
                  ) : (
                    <span className="text-muted">Unknown</span>
                  )}
                </Cell>
              </tr>
            ))}
          </DataTable>
        )}
      </Section>
      <Pager
        page={current}
        pageSize={PAGE_SIZE}
        shown={shown.length}
        total={clients.length}
        onPage={setPage}
      />
    </div>
  );
}
