import { Badge } from "@/components/details/primitives";
import { AttributeChanges } from "@/components/compare/attribute-changes";
import { RunListLines } from "@/components/compare/run-list-lines";
import { Cell, DataTable } from "@/components/ui/data-table";
import { Section } from "@/components/ui/section";
import { RevisionId } from "@/components/revision-id";
import type { CookbookChange, LockComparison, LockedCookbook } from "@/lib/cinc/policy-lock";

const COOKBOOK_CHANGES = {
  upgraded: { label: "Upgraded", tone: "success" },
  downgraded: { label: "Downgraded", tone: "warn" },
  content: { label: "Same version, different content", tone: "warn" },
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
              <RunListLines lines={r.lines} />
            </div>
          ))
        )}
      </Section>

      <Section title="Attributes">
        {attributes.length === 0 ? (
          <p className="text-sm text-muted">No changes.</p>
        ) : (
          <AttributeChanges changes={attributes} from={from} to={to} />
        )}
      </Section>
    </div>
  );
}
