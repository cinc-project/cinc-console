import { Badge } from "@/components/details/primitives";
import { Cell, DataTable } from "@/components/ui/data-table";
import { Section } from "@/components/ui/section";
import { RevisionId } from "@/components/revision-id";
import { cn } from "@/lib/utils";
import type { CookbookChange, LockComparison, LockedCookbook } from "@/lib/cinc/policy-lock";
import { attributeText } from "./lock-details";

const COOKBOOK_CHANGES = {
  upgraded: { label: "Upgraded", tone: "success" },
  downgraded: { label: "Downgraded", tone: "warn" },
  content: { label: "Same version, different content", tone: "warn" },
  added: { label: "Added", tone: "primary" },
  removed: { label: "Removed", tone: "danger" },
} as const;

const ATTRIBUTE_CHANGES = {
  changed: { label: "Changed", tone: "muted" },
  added: { label: "Added", tone: "primary" },
  removed: { label: "Removed", tone: "danger" },
} as const;

function CookbookSide({
  cookbook,
  kind,
}: {
  cookbook: LockedCookbook | null;
  kind: CookbookChange["kind"];
}) {
  if (!cookbook) return <span className="text-muted">Not included</span>;
  return (
    <>
      <span className="font-mono">{cookbook.version ?? "—"}</span>
      {/* The version is the same, so show what isn't. */}
      {kind === "content" && cookbook.identifier && (
        <span className="block text-xs text-muted">
          <RevisionId revision={cookbook.identifier} />
        </span>
      )}
    </>
  );
}

/** Two policy locks, side by side: what a promotion from one to the other changes. */
export function LockComparisonView({
  comparison,
  from,
  to,
}: {
  comparison: LockComparison;
  /** Column headings. */
  from: string;
  to: string;
}) {
  const { cookbooks, unchangedCookbooks, runLists, attributes } = comparison;
  return (
    <div className="space-y-4">
      <Section
        title="Cookbooks"
        description={
          <span role="status">
            {cookbooks.length} changed, {unchangedCookbooks} unchanged
          </span>
        }
      >
        {cookbooks.length > 0 && (
          <DataTable
            caption="Cookbook changes"
            columns={[
              { label: "Cookbook", className: "w-[24%]" },
              { label: from, className: "w-[22%]" },
              { label: to === from ? `${to} (to)` : to, className: "w-[22%]" },
              { label: "Change" },
            ]}
          >
            {cookbooks.map((c) => (
              <tr key={c.name}>
                <Cell header mono>
                  {c.name}
                </Cell>
                <Cell>
                  <CookbookSide cookbook={c.from} kind={c.kind} />
                </Cell>
                <Cell>
                  <CookbookSide cookbook={c.to} kind={c.kind} />
                </Cell>
                <Cell>
                  <Badge tone={COOKBOOK_CHANGES[c.kind].tone}>{COOKBOOK_CHANGES[c.kind].label}</Badge>
                </Cell>
              </tr>
            ))}
          </DataTable>
        )}
      </Section>

      <Section title="Run list">
        {runLists.length === 0 ? (
          <p className="text-sm text-muted">No changes.</p>
        ) : (
          runLists.map((r) => (
            <div key={r.name ?? ""} className="space-y-2">
              {r.name !== null && (
                <h3 className="text-sm text-muted">
                  Named run list <span className="font-mono text-text">{r.name}</span>
                </h3>
              )}
              <ol className="space-y-1.5 rounded-md border border-border bg-bg px-3 py-2.5 text-sm">
                {r.lines.map((l, i) => (
                  <li
                    key={i}
                    className={cn(
                      "flex flex-wrap items-baseline gap-x-2",
                      l.change === "same" && "text-muted",
                      l.change === "added" && "text-success",
                      l.change === "removed" && "text-danger-soft",
                    )}
                  >
                    <span aria-hidden="true" className="w-2 font-mono">
                      {{ same: "", added: "+", removed: "−" }[l.change]}
                    </span>
                    <span className="min-w-0 break-all font-mono">{l.item}</span>
                    {l.change !== "same" && <span>{l.change}</span>}
                  </li>
                ))}
              </ol>
            </div>
          ))
        )}
      </Section>

      <Section title="Attributes">
        {attributes.length === 0 ? (
          <p className="text-sm text-muted">No changes.</p>
        ) : (
          <DataTable
            caption="Attribute changes"
            columns={[
              { label: "Attribute", className: "w-[36%]" },
              { label: from, className: "w-[22%]" },
              { label: to === from ? `${to} (to)` : to, className: "w-[22%]" },
              { label: "Change" },
            ]}
          >
            {attributes.map((a) => (
              <tr key={`${a.level} ${a.path}`}>
                <Cell header mono className="break-all">
                  {a.path}
                  {a.level === "override" && (
                    <span className="block font-sans text-xs text-muted">Override</span>
                  )}
                </Cell>
                <Cell mono className="break-all">
                  {a.kind === "added" ? (
                    <span className="font-sans text-muted">Not set</span>
                  ) : (
                    attributeText(a.from)
                  )}
                </Cell>
                <Cell mono className="break-all">
                  {a.kind === "removed" ? (
                    <span className="font-sans text-muted">Not set</span>
                  ) : (
                    attributeText(a.to)
                  )}
                </Cell>
                <Cell>
                  <Badge tone={ATTRIBUTE_CHANGES[a.kind].tone}>{ATTRIBUTE_CHANGES[a.kind].label}</Badge>
                </Cell>
              </tr>
            ))}
          </DataTable>
        )}
      </Section>
    </div>
  );
}
