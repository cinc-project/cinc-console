import { Badge } from "@/components/details/primitives";
import { Cell, DataTable } from "@/components/ui/data-table";
import type { AttributeChange, LockedAttribute } from "@/lib/cinc/policy-lock";

const CHANGES = {
  changed: { label: "Changed", tone: "muted" },
  added: { label: "Added", tone: "primary" },
  removed: { label: "Removed", tone: "danger" },
} as const;

/** An attribute as it would be written, so "2" and 2 look different. */
export function attributeText(value: unknown): string {
  return JSON.stringify(value) ?? "";
}

/** Attributes that differ between two sides, with both values. */
export function AttributeChanges({
  changes,
  from,
  to,
  changeLabel = "Change",
  unchanged = [],
  kindLabel = (kind) => CHANGES[kind].label,
}: {
  changes: AttributeChange[];
  /** Column headings. */
  from: string;
  to: string;
  changeLabel?: string;
  /** Attributes with one value on both sides, listed after the changes. */
  unchanged?: LockedAttribute[];
  kindLabel?: (kind: AttributeChange["kind"]) => string;
}) {
  const side = (set: boolean, value: unknown) =>
    set ? attributeText(value) : <span className="font-sans text-muted">Not set</span>;
  return (
    <DataTable
      caption="Attribute changes"
      columns={[
        { label: "Attribute", className: "w-[36%]" },
        { label: from, className: "w-[22%]" },
        { label: to === from ? `${to} (to)` : to, className: "w-[22%]" },
        { label: changeLabel },
      ]}
    >
      {changes.map((a) => (
        <tr key={`${a.level} ${a.path}`}>
          <Cell header mono className="break-all">
            {a.path}
            {a.level === "override" && (
              <span className="block font-sans text-xs text-muted">Override</span>
            )}
          </Cell>
          <Cell mono className="break-all">
            {side(a.kind !== "added", a.from)}
          </Cell>
          <Cell mono className="break-all">
            {side(a.kind !== "removed", a.to)}
          </Cell>
          <Cell>
            <Badge tone={CHANGES[a.kind].tone}>{kindLabel(a.kind)}</Badge>
          </Cell>
        </tr>
      ))}
      {unchanged.map((a) => (
        <tr key={`${a.level} ${a.path}`}>
          <Cell header mono className="break-all">
            {a.path}
          </Cell>
          <Cell mono className="break-all">
            {attributeText(a.value)}
          </Cell>
          <Cell mono className="break-all">
            {attributeText(a.value)}
          </Cell>
          <Cell>
            <span className="text-muted">Same</span>
          </Cell>
        </tr>
      ))}
    </DataTable>
  );
}
