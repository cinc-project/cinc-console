import { SideSelects } from "@/components/compare/side-selects";
import { shortRevision } from "@/components/revision-id";
import type { GroupPin } from "./promote-dialog";

/** The two sides of a policy comparison: a group's pin, or any revision. */
export function CompareSelects({
  from,
  to,
  pins,
  revisions,
}: {
  from: string;
  to: string;
  pins: GroupPin[];
  revisions: string[];
}) {
  return (
    <SideSelects from={from} to={to}>
      <optgroup label="Policy groups">
        {pins
          .filter((g) => g.revision !== null)
          .map((g) => (
            <option key={g.name} value={`group:${g.name}`}>
              {g.name} · {shortRevision(g.revision ?? "")}
            </option>
          ))}
      </optgroup>
      <optgroup label="Revisions">
        {revisions.map((r) => (
          <option key={r} value={`revision:${r}`}>
            {shortRevision(r)}
          </option>
        ))}
      </optgroup>
    </SideSelects>
  );
}
