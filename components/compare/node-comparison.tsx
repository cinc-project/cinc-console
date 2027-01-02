import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/details/primitives";
import { Cell, DataTable } from "@/components/ui/data-table";
import { Section } from "@/components/ui/section";
import type { NodeActivity } from "@/lib/cinc/activity";
import type { NodeComparison } from "@/lib/cinc/compare-nodes";
import { relativeAgo } from "@/lib/time";
import { count, list } from "@/lib/wording";
import { AttributeChanges } from "./attribute-changes";
import { RunListLines } from "./run-list-lines";

type Side = { name: string; ohaiTime: number | null; activity: NodeActivity };

const STATUS = {
  ok: { tone: "success", label: "Healthy" },
  failing: { tone: "warn", label: "Runs likely failing" },
  offline: { tone: "danger", label: "Offline" },
  missing: { tone: "danger", label: "Missing" },
} as const;

function Tags({ tags }: { tags: string[] }) {
  if (tags.length === 0) return <span className="text-muted">None</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {tags.map((t) => (
        <Badge key={t}>{t}</Badge>
      ))}
    </span>
  );
}

/** Two nodes side by side: what differs, or everything. */
export function NodeComparisonView({
  comparison,
  from,
  to,
  now,
  showAll,
  showAllHref,
  differencesHref,
}: {
  comparison: NodeComparison;
  from: Side;
  to: Side;
  /** Unix ms. */
  now: number;
  showAll: boolean;
  showAllHref: string;
  differencesHref: string;
}) {
  const { basics, tags, runList, cookbooks, attributes, sameAttributes } = comparison;
  const sameRunList = runList.every((l) => l.change === "same");
  const sameCookbooks = cookbooks.filter((c) => c.from === c.to);
  const shownCookbooks = showAll ? cookbooks : cookbooks.filter((c) => c.from !== c.to);
  const shownBasics = showAll ? basics : basics.filter((r) => r.from !== r.to);
  const matches = [
    ...basics.filter((r) => r.from === r.to).map((r) => r.label),
    ...(sameRunList && runList.length > 0 ? ["Run list"] : []),
  ].map((label, i) => {
    const words = label === "Cinc Client" ? label : label.toLowerCase();
    return i === 0 ? `The ${words}` : words;
  });
  const matching = [
    ...matches,
    ...(sameCookbooks.length ? [count(sameCookbooks.length, "cookbook")] : []),
  ];
  const oneMatch = matching.length === 1 && (matches.length === 1 || sameCookbooks.length === 1);
  const toHeading = to.name === from.name ? `${to.name} (second)` : to.name;
  const value = (v: string | null, mono?: boolean): ReactNode =>
    v === null ? (
      <span className="text-muted">Not reported</span>
    ) : mono ? (
      <span className="font-mono">{v}</span>
    ) : (
      v
    );
  const sides = [from, to];

  return (
    <div className="space-y-4">
      <p role="status" className="text-sm text-muted">
        {showAll ? "Showing everything." : "Showing only what differs."}{" "}
        {!showAll && matching.length > 0 && `${list(matching)} ${oneMatch ? "matches" : "match"}. `}
        <Link
          href={showAll ? differencesHref : showAllHref}
          scroll={false}
          className="text-link underline"
        >
          {showAll ? "Show only what differs" : "Show everything"}
        </Link>
      </p>

      <Section title="Basics">
        <DataTable
          caption="Basics"
          columns={[
            { label: "Setting", className: "w-[24%]" },
            { label: from.name, className: "w-[38%]" },
            { label: toHeading },
          ]}
        >
          <tr>
            <Cell header>Status</Cell>
            {sides.map((s, i) => (
              <Cell key={i}>
                <Badge status tone={STATUS[s.activity].tone}>{STATUS[s.activity].label}</Badge>
              </Cell>
            ))}
          </tr>
          <tr>
            <Cell header>Last check-in</Cell>
            {sides.map((s, i) => (
              <Cell key={i}>
                {s.ohaiTime === null ? "Never" : relativeAgo(now - s.ohaiTime * 1000)}
              </Cell>
            ))}
          </tr>
          {shownBasics.map((r) => (
            <tr key={r.label}>
              <Cell header>{r.label}</Cell>
              <Cell className="break-all">{value(r.from, r.mono)}</Cell>
              <Cell className="break-all">{value(r.to, r.mono)}</Cell>
            </tr>
          ))}
          {(showAll || !tags.same) && (
            <tr>
              <Cell header>Tags</Cell>
              <Cell>
                <Tags tags={tags.from} />
              </Cell>
              <Cell>
                <Tags tags={tags.to} />
              </Cell>
            </tr>
          )}
        </DataTable>
      </Section>

      <Section title="Run list">
        {runList.length === 0 ? (
          <p className="text-sm text-muted">Both are empty.</p>
        ) : sameRunList && !showAll ? (
          <p className="text-sm text-muted">No differences.</p>
        ) : (
          <RunListLines
            lines={runList}
            words={{ added: `only on ${to.name}`, removed: `only on ${from.name}` }}
          />
        )}
      </Section>

      <Section title="Cookbooks" description="From each node's last successful run.">
        {shownCookbooks.length === 0 ? (
          <p className="text-sm text-muted">
            {cookbooks.length === 0 ? "Neither node has reported any." : "No differences."}
          </p>
        ) : (
          <DataTable
            caption="Cookbooks"
            columns={[
              { label: "Cookbook", className: "w-[26%]" },
              { label: `${from.name} ran`, className: "w-[22%]" },
              { label: `${toHeading} ran`, className: "w-[22%]" },
              { label: "Difference" },
            ]}
          >
            {shownCookbooks.map((c) => (
              <tr key={c.name}>
                <Cell header mono className="break-all">
                  {c.name}
                </Cell>
                {[c.from, c.to].map((v, i) => (
                  <Cell key={i}>
                    {v === null ? (
                      <span className="text-muted">Not used</span>
                    ) : (
                      <span className="font-mono">{v}</span>
                    )}
                  </Cell>
                ))}
                <Cell>
                  {c.older ? (
                    <Badge tone="warn">Older on {c.older === "from" ? from.name : to.name}</Badge>
                  ) : c.from === c.to ? (
                    <span className="text-muted">Same</span>
                  ) : (
                    <Badge>{c.to === null ? `Only on ${from.name}` : `Only on ${to.name}`}</Badge>
                  )}
                </Cell>
              </tr>
            ))}
          </DataTable>
        )}
      </Section>

      <Section
        title="Attributes"
        description="Values that nodes report about themselves, such as IP address and uptime, are left out."
      >
        {attributes.length + (showAll ? sameAttributes.length : 0) === 0 ? (
          <p className="text-sm text-muted">No differences.</p>
        ) : (
          <AttributeChanges
            changes={attributes}
            unchanged={showAll ? sameAttributes : []}
            from={from.name}
            to={to.name}
            changeLabel="Difference"
            kindLabel={(kind) =>
              kind === "changed"
                ? "Changed"
                : `Only on ${kind === "added" ? to.name : from.name}`
            }
          />
        )}
      </Section>
    </div>
  );
}
