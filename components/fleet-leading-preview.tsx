import {
  HistogramSkeleton,
  ListSkeleton,
  TILE_BOX,
  TILE_GRID,
  TILE_GRID_5,
  TileBody,
  TileSkeleton,
} from "@/components/fleet-skeleton";
import type { FleetCounts } from "@/lib/cinc/fleet-counts";

/**
 * The fast first-paint of the dashboard, shown inside the Suspense fallback
 * while the heavy fleet sweep loads. The Recent, Missing and Unconfigured
 * counts come from cheap `rows=0` searches (resolved by `countsPromise`), so
 * they appear well before the full snapshot. The Outdated tile, the histogram
 * and the node list still need the sweep — they stay skeletons here and the interactive `FleetDashboard`
 * replaces this whole preview once the snapshot lands.
 *
 * These tiles are intentionally non-interactive: there's no node list yet for a
 * tile filter to act on, so they render as plain cards, not filter buttons.
 */
export async function LeadingPreview({
  countsPromise,
}: {
  countsPromise: Promise<FleetCounts>;
}) {
  const counts = await countsPromise;
  return (
    <div className="space-y-4">
      <p role="status" className="sr-only">
        Loaded the fleet summary; loading the node list…
      </p>
      <div className={counts.contact ? TILE_GRID_5 : TILE_GRID}>
        <PreviewTile
          label="Checked in · last hour"
          help="Reported within the hour"
          count={counts.recent}
          tone="success"
        />
        {counts.contact ? (
          <>
            <TileSkeleton label="Runs likely failing" />
            <TileSkeleton label="Offline" />
          </>
        ) : (
          <PreviewTile
            label="Missing"
            help="No check-in in 12 hours"
            count={counts.missing}
            tone="danger"
          />
        )}
        <PreviewTile
          label="Unconfigured"
          help="Empty run list or left in _default"
          count={counts.unconfigured}
          tone="warn"
        />
        {/* Outdated classification needs the full sweep + lifecycle data. */}
        <TileSkeleton label="Outdated clients" />
      </div>
      <HistogramSkeleton />
      <ListSkeleton />
    </div>
  );
}

function PreviewTile({
  label,
  help,
  count,
  tone,
}: {
  label: string;
  help: string;
  count: number | null;
  tone: "success" | "danger" | "warn";
}) {
  const toneText = {
    success: "text-success",
    danger: "text-danger",
    warn: "text-warn",
  }[tone];
  return (
    <div className={`${TILE_BOX} border-border`}>
      <TileBody label={label} tone={toneText} value={count ?? "—"} help={help} />
    </div>
  );
}
