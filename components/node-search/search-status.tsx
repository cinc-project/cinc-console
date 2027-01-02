import { Badge } from "@/components/details/primitives";
import { SEARCH_STATUSES, type SearchStatus } from "@/lib/node-query";

const TONES = {
  ok: "success",
  behind: "muted",
  failing: "warn",
  offline: "danger",
  missing: "danger",
} as const;

/** A node's status. One with nothing to run isn't called healthy, as on the dashboard. */
export function SearchStatusBadge({
  status,
  emptyRunList = false,
}: {
  status: SearchStatus;
  emptyRunList?: boolean;
}) {
  if (status === "ok" && emptyRunList) {
    return (
      <Badge status tone="warn">
        <span className="whitespace-nowrap">Empty run list</span>
      </Badge>
    );
  }
  return (
    <Badge status tone={TONES[status]}>
      <span className="whitespace-nowrap">
        {SEARCH_STATUSES.find((s) => s.value === status)?.label}
      </span>
    </Badge>
  );
}
