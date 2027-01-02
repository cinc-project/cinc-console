import { Badge } from "@/components/details/primitives";
import type { RolloutState } from "@/lib/cinc/rollout";

const STATES = {
  on: { label: "On the pinned revision", tone: "success" },
  waiting: { label: "Waiting for next run", tone: "muted" },
  failing: { label: "Runs likely failing", tone: "warn" },
  offline: { label: "Offline", tone: "danger" },
  missing: { label: "Missing", tone: "danger" },
} as const;

export function RolloutStatus({ state }: { state: RolloutState }) {
  const { label, tone } = STATES[state];
  return (
    <Badge status tone={tone}>
      <span className="whitespace-nowrap">{label}</span>
    </Badge>
  );
}
