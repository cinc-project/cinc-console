"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Cell, DataTable } from "@/components/ui/data-table";
import { Section } from "@/components/ui/section";
import { CommandLine } from "@/components/command-line";
import { encryptionOf } from "@/lib/encrypted";
import { Badge, DetailSection, ScalarValue, isRecord } from "./primitives";
import { AttributeTree } from "./attribute-tree";

function EncryptedValue({ value, showCiphertext }: { value: unknown; showCiphertext: boolean }) {
  const encryption = encryptionOf(value);
  return (
    <>
      <span className="flex flex-wrap items-center gap-2">
        <Badge tone="primary">Encrypted</Badge>
        <span className="text-muted">
          {encryption?.cipher}
          {encryption?.format != null && `, format ${encryption.format}`}
        </span>
      </span>
      {showCiphertext && (
        <pre className="mt-2 whitespace-pre-wrap break-all font-mono text-xs text-muted">
          {JSON.stringify(value, null, 2)}
        </pre>
      )}
    </>
  );
}

/**
 * Curated read-only view of a data bag item. The item's `id` is already the
 * page title, so only the remaining contents are shown: as an attribute tree,
 * or, when some of it is encrypted, as a table that says which values are.
 */
export function DataBagItemDetails({
  data,
  bag,
  id,
}: {
  data: unknown;
  bag: string;
  id: string;
}) {
  const [showCiphertext, setShowCiphertext] = useState(false);
  const item = isRecord(data) ? data : {};
  const contents = Object.entries(item).filter(([key]) => key !== "id");
  const encrypted = contents.filter(([, value]) => encryptionOf(value) !== null).length;

  if (encrypted === 0) {
    return (
      <DetailSection title="Contents">
        <AttributeTree data={Object.fromEntries(contents)} />
      </DetailSection>
    );
  }
  return (
    <div className="space-y-4">
      <Section
        title="Contents"
        description={`${encrypted} of ${contents.length} value${contents.length === 1 ? "" : "s"} ${encrypted === 1 ? "is" : "are"} encrypted.`}
        action={
          <Button
            variant="link"
            aria-pressed={showCiphertext}
            onClick={() => setShowCiphertext((v) => !v)}
          >
            Show ciphertext
          </Button>
        }
      >
        <DataTable
          caption={`Contents of ${id}`}
          columns={[{ label: "Value", className: "w-[30%]" }, { label: "Contents" }]}
        >
          {contents.map(([key, value]) => (
            <tr key={key}>
              <Cell header mono className="break-all align-top">
                {key}
              </Cell>
              <Cell className="break-words">
                {encryptionOf(value) ? (
                  <EncryptedValue value={value} showCiphertext={showCiphertext} />
                ) : typeof value === "object" && value !== null ? (
                  <AttributeTree data={value} />
                ) : (
                  <span className="break-all font-mono">
                    <ScalarValue value={value} />
                  </span>
                )}
              </Cell>
            </tr>
          ))}
        </DataTable>
      </Section>
      <Section title="Changing an encrypted value">
        <p className="text-sm">
          Only someone with the secret can read or change these values. The server and this console
          don&apos;t have it. Use the command line:
        </p>
        <code className="block rounded-md border border-border bg-bg px-3 py-2.5 font-mono text-sm break-words">
          <CommandLine line={`cinc databag secret edit ${bag} ${id} --secret-file PATH`} />
        </code>
      </Section>
    </div>
  );
}
