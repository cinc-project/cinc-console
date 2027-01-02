import { Cell, DataTable } from "@/components/ui/data-table";
import { Section } from "@/components/ui/section";
import { RevisionId } from "@/components/revision-id";
import type { PolicyLock } from "@/lib/cinc/policy-lock";

/** An attribute as it would be written, so "2" and 2 look different. */
export function attributeText(value: unknown): string {
  return JSON.stringify(value) ?? "";
}

/** What one policy revision locks: run lists, cookbooks and attributes. */
export function LockDetails({ lock }: { lock: PolicyLock }) {
  return (
    <div className="space-y-4">
      <Section title="Run list">
        {lock.runList.length === 0 ? (
          <p className="text-sm text-muted">Empty run list.</p>
        ) : (
          <ol className="list-inside list-decimal space-y-1.5 font-mono text-sm">
            {lock.runList.map((item, i) => (
              <li key={i} className="break-all">
                {item}
              </li>
            ))}
          </ol>
        )}
        {lock.namedRunLists.map((r) => (
          <p key={r.name} className="break-words text-sm text-muted">
            Named run list <span className="font-mono text-text">{r.name}</span>:{" "}
            {r.items.length ? r.items.join(", ") : "empty"}
          </p>
        ))}
      </Section>

      <Section title="Locked cookbooks">
        {lock.cookbooks.length === 0 ? (
          <p className="text-sm text-muted">No cookbooks.</p>
        ) : (
          <DataTable
            caption="Locked cookbooks"
            columns={[
              { label: "Cookbook", className: "w-[28%]" },
              { label: "Version", className: "w-1/5" },
              { label: "Content ID", className: "w-[28%]" },
              { label: "Source" },
            ]}
          >
            {lock.cookbooks.map((c) => (
              <tr key={c.name}>
                <Cell header mono>
                  {c.name}
                </Cell>
                <Cell mono>{c.version ?? "—"}</Cell>
                <Cell>{c.identifier ? <RevisionId revision={c.identifier} /> : "—"}</Cell>
                <Cell>{c.source}</Cell>
              </tr>
            ))}
          </DataTable>
        )}
      </Section>

      <Section title="Attributes">
        {lock.attributes.length === 0 ? (
          <p className="text-sm text-muted">This revision sets no attributes.</p>
        ) : (
          <DataTable
            caption="Attributes"
            columns={[
              { label: "Attribute", className: "w-[44%]" },
              { label: "Level", className: "w-1/5" },
              { label: "Value" },
            ]}
          >
            {lock.attributes.map((a) => (
              <tr key={`${a.level} ${a.path}`}>
                <Cell header mono className="break-all">
                  {a.path}
                </Cell>
                <Cell>{a.level === "default" ? "Default" : "Override"}</Cell>
                <Cell mono className="break-all">
                  {attributeText(a.value)}
                </Cell>
              </tr>
            ))}
          </DataTable>
        )}
      </Section>
    </div>
  );
}
