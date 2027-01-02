import { Card } from "@/components/ui/card";
import { PlatformIcon } from "@/components/platform/platform-icon";
import { platformLabel } from "@/lib/platform-name";
import type { NodeSummary } from "@/lib/cinc/fleet";

/** What the fleet runs, most common first. */
export function PlatformBreakdown({ nodes }: { nodes: NodeSummary[] }) {
  const groups = new Map<string, { platform: string; label: string; count: number }>();
  for (const n of nodes) {
    if (!n.platform) continue;
    const label = platformLabel(n.platform, n.platformVersion) ?? n.platform;
    const g = groups.get(label) ?? { platform: n.platform, label, count: 0 };
    g.count++;
    groups.set(label, g);
  }
  const top = [...groups.values()].sort((a, b) => b.count - a.count).slice(0, 5);
  const max = Math.max(1, ...top.map((g) => g.count));
  return (
    <Card flush className="p-4">
      <h2 id="platforms" className="text-base font-semibold text-text">Platforms</h2>
      {top.length === 0 ? (
        <p className="mt-4 text-sm text-muted">No node has reported a platform yet.</p>
      ) : (
        <ul aria-labelledby="platforms" className="mt-3 space-y-2.5">
          {top.map((g) => (
            <li key={g.label} className="grid grid-cols-[1.25rem_7.5rem_minmax(0,1fr)_2rem] items-center gap-2 text-sm">
              <span aria-hidden="true" className="text-muted-strong"><PlatformIcon platform={g.platform} className="h-4 w-4" /></span>
              <span className="truncate">{g.label}</span>
              <span aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-surface-2">
                <span className="block h-full rounded-full bg-link" style={{ width: `${(g.count / max) * 100}%` }} />
              </span>
              <span className="text-right tabular-nums text-muted-strong">{g.count}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
