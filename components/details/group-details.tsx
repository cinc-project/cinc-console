import { DetailSection, Chips, isRecord } from "./primitives";
import { GroupMembersEditor } from "./group-members-editor";
import type { SaveEdit } from "@/lib/cinc/action";

/**
 * Curated view of a group: its member users, clients, and nested groups, plus
 * the server-computed `actors` union. When a save action is supplied the
 * membership becomes editable (without raw JSON); `actors` stays read-only
 * since the server derives it.
 */
export function GroupDetails({
  data,
  onSaveMembers,
}: {
  data: unknown;
  /** When provided, group membership becomes editable and saves via this action. */
  onSaveMembers?: SaveEdit;
}) {
  const group = isRecord(data) ? data : {};

  const names = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);
  const direct = new Set([...names(group.users), ...names(group.clients)]);
  const viaGroups = names(group.actors).filter((a) => !direct.has(a));

  return (
    <div className="space-y-4">
      {onSaveMembers ? (
        <GroupMembersEditor data={group} onSave={onSaveMembers} />
      ) : (
        <>
          <DetailSection title="Users">
            <Chips items={group.users} mono empty="No users." />
          </DetailSection>

          <DetailSection title="Clients">
            <Chips items={group.clients} mono empty="No clients." />
          </DetailSection>

          <DetailSection title="Groups">
            <Chips items={group.groups} mono empty="No nested groups." />
          </DetailSection>
        </>
      )}

      {viaGroups.length > 0 && (
        <DetailSection title="Also members through nested groups">
          <Chips items={viaGroups} mono />
        </DetailSection>
      )}
    </div>
  );
}
