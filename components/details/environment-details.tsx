import type { ReactNode } from "react";
import {
  DetailSection,
  FieldGrid,
  Field,
  KeyValueTable,
  ScalarValue,
  isRecord,
} from "./primitives";
import { AttributeTree } from "./attribute-tree";
import { DescriptionEditor } from "./description-editor";
import { CookbookConstraintsEditor } from "./cookbook-constraints-editor";
import type { SaveEdit } from "@/lib/cinc/action";

/**
 * Curated read-only view of an environment: description, cookbook version
 * constraints, and the default/override attribute trees. With save actions the
 * overview (description) and cookbook constraints become editable.
 */
export function EnvironmentDetails({
  data,
  onSaveOverview,
  onSaveConstraints,
  usedBy,
}: {
  data: unknown;
  /** A `Field` saying what uses it, last in the overview. */
  usedBy?: ReactNode;
  /** When provided, the overview (description) becomes editable. */
  onSaveOverview?: SaveEdit;
  /** When provided, the cookbook version constraints become editable. */
  onSaveConstraints?: SaveEdit;
}) {
  const env = isRecord(data) ? data : {};

  return (
    <div className="space-y-4">
      {onSaveOverview ? (
        <DescriptionEditor data={env} onSave={onSaveOverview}>
          {usedBy}
        </DescriptionEditor>
      ) : (
        <DetailSection title="Overview">
          <FieldGrid>
            <Field label="Description">
              <ScalarValue value={env.description} />
            </Field>
            {usedBy}
          </FieldGrid>
        </DetailSection>
      )}

      {onSaveConstraints ? (
        <CookbookConstraintsEditor data={env} onSave={onSaveConstraints} />
      ) : (
        <DetailSection title="Cookbook version constraints">
          <KeyValueTable
            data={env.cookbook_versions}
            emptyText="No version constraints."
          />
        </DetailSection>
      )}

      <DetailSection title="Default attributes">
        <AttributeTree data={env.default_attributes} />
      </DetailSection>

      <DetailSection title="Override attributes">
        <AttributeTree data={env.override_attributes} />
      </DetailSection>
    </div>
  );
}
