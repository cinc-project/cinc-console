"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { WarningBox } from "@/components/ui/warning-box";

/**
 * A private key the server returned once (a new client, a generated or
 * regenerated key). It can't be fetched again, so the user is told to save it
 * now and can copy it or download it as `<filename>.pem`.
 */
export function OneTimeKey({
  filename,
  privateKey,
  label,
  hint,
  actions,
  next,
}: {
  filename: string;
  privateKey: string;
  /** Accessible name of the key text, e.g. "Private key for web01". */
  label: string;
  /** Where the key is used, appended to the warning. */
  hint?: ReactNode;
  /** Extra buttons after Copy and Download, e.g. Done. */
  actions?: ReactNode;
  /** The main button to go on with, at the far end; Copy is secondary then. */
  next?: ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function copyKey() {
    try {
      await navigator.clipboard.writeText(privateKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Couldn't copy — select the key and copy manually.");
    }
  }

  function downloadKey() {
    const blob = new Blob([privateKey], { type: "application/x-pem-file" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${filename}.pem`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <WarningBox role="alert" title="Save this private key now">
        <p>
          It&apos;s shown only once.{hint ? <> {hint}</> : null}
        </p>
      </WarningBox>

      <textarea
        readOnly
        rows={14}
        value={privateKey}
        aria-label={label}
        spellCheck={false}
        className="w-full rounded-md border border-control bg-bg p-3 font-mono text-xs text-text"
      />

      <div className="flex flex-wrap gap-2">
        <Button variant={next ? "secondary" : "primary"} onClick={copyKey}>{copied ? "Copied ✓" : "Copy key"}</Button>
        <Button variant="secondary" onClick={downloadKey}>
          Download .pem
        </Button>
        {actions}
        {next && <div className="ml-auto">{next}</div>}
      </div>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
