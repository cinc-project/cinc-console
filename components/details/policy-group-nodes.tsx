import Link from "next/link";
import { Section } from "@/components/ui/section";
import type { PolicyNode } from "@/lib/cinc/rollout";

/** Bounds the DOM; the count above the list is always the full total. */
const MAX_SHOWN = 50;

/**
 * Nodes in the group whose policy it doesn't pin, so they have nothing to run.
 * `error` is the read explanation when the node search failed or was
 * forbidden; the rest of the page still renders.
 */
export function PolicyGroupNodes({
  org,
  nodes,
  error,
}: {
  org: string;
  nodes: PolicyNode[];
  error?: string;
}) {
  const shown = nodes.slice(0, MAX_SHOWN);
  return (
    <Section
      title={error ? "Nodes" : "Nodes without a pinned policy"}
      description={error ? undefined : "They are in this group, but it doesn’t pin the policy they ask for."}
    >
      {error ? (
        <p className="text-sm text-muted">{error}</p>
      ) : (
        <div className="space-y-2">
          <p className="text-sm text-muted">
            {nodes.length} node{nodes.length === 1 ? "" : "s"}
            {nodes.length > shown.length && `, showing the first ${shown.length}`}
          </p>
          <ul className="divide-y divide-border overflow-hidden rounded-md border border-border">
            {shown.map((n) => (
              <li
                key={n.name}
                className="flex flex-wrap items-baseline justify-between gap-2 px-3 py-1.5 text-sm"
              >
                <Link
                  href={`/orgs/${encodeURIComponent(org)}/nodes/${encodeURIComponent(n.name)}`}
                  className="font-mono text-text hover:text-link"
                >
                  {n.name}
                </Link>
                {n.policyName && (
                  <span className="font-mono text-muted">
                    <span className="sr-only">policy </span>
                    {n.policyName}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Section>
  );
}
