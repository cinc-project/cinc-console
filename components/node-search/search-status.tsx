import { Badge } from "@/components/details/primitives";
import { SEARCH_STATUSES, type SearchStatus } from "@/lib/node-query";

const TONES = {
  ok: "success",
  behind: "muted",
  failing: "warn",
  offline: "danger",
  missing: "danger",
} as const;

export function SearchStatusBadge({ status }: { status: SearchStatus }) {
  return (
    <Badge status tone={TONES[status]}>
      <span className="whitespace-nowrap">
        {SEARCH_STATUSES.find((s) => s.value === status)?.label}
      </span>
    </Badge>
  );
}
