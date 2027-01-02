import type { ReactNode } from "react";
import {
  DetailSection,
  FieldGrid,
  Field,
  RunList,
  KeyValueTable,
  ScalarValue,
  isRecord,
} from "./primitives";
import { AttributeTree } from "./attribute-tree";
import { RunListEditor } from "./run-list-editor";
import type { LoadRunListChoices } from "./run-list-picker";
import { DescriptionEditor } from "./description-editor";
import type { SaveEdit } from "@/lib/cinc/action";

/**
 * Curated read-only view of a role: description, the default run list, any
 * per-environment run lists, and the default/override attribute trees. When
 * save actions are supplied the overview and run list become editable.
 */
export function RoleDetails({
  data,
  onSaveRunList,
  onSaveOverview,
  loadChoices,
  usedBy,
}: {
  data: unknown;
  /** A `Field` saying what uses it, last in the overview. */
  usedBy?: ReactNode;
  /** When provided, the run list becomes editable and saves via this action. */
  onSaveRunList?: SaveEdit;
  /** When provided, the overview (description) becomes editable. */
  onSaveOverview?: SaveEdit;
  /** Suggestions for the run list editor. */
  loadChoices?: LoadRunListChoices;
}) {
  const role = isRecord(data) ? data : {};

  return (
    <div className="space-y-4">
      {onSaveOverview ? (
        <DescriptionEditor data={role} onSave={onSaveOverview}>
          {usedBy}
        </DescriptionEditor>
      ) : (
        <DetailSection title="Overview">
          <FieldGrid>
            <Field label="Description">
              <ScalarValue value={role.description} />
            </Field>
            {usedBy}
          </FieldGrid>
        </DetailSection>
      )}

      {onSaveRunList && loadChoices ? (
        <RunListEditor data={role} onSave={onSaveRunList} loadChoices={loadChoices} />
      ) : (
        <DetailSection title="Run list">
          <RunList items={role.run_list} />
        </DetailSection>
      )}

      <DetailSection title="Per-environment run lists">
        <KeyValueTable
          data={role.env_run_lists}
          emptyText="No environment-specific run lists."
        />
      </DetailSection>

      <DetailSection title="Default attributes">
        <AttributeTree data={role.default_attributes} />
      </DetailSection>

      <DetailSection title="Override attributes">
        <AttributeTree data={role.override_attributes} />
      </DetailSection>
    </div>
  );
}
