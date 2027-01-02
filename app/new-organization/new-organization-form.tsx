"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { OneTimeKey } from "@/components/one-time-key";
import { Button, buttonClass } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Section } from "@/components/ui/section";
import { orgFullNameError, orgNameError, suggestOrgName } from "@/lib/org-name";
import type { CreatedOrg } from "./actions";

const ERRORS: Record<string, string> = {
  forbidden: "You don't have permission to create organizations.",
  conflict: "An organization with this short name already exists. Choose another.",
};

/** Names an organization, then shows its validator's key, once. */
export function NewOrganizationForm({
  onCreate,
}: {
  onCreate: (name: string, fullName: string) => Promise<CreatedOrg | { error: string }>;
}) {
  const id = useId();
  const [fullName, setFullName] = useState("");
  // null until someone edits it; it follows the display name until then.
  const [typedName, setTypedName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedOrg | null>(null);
  const [pending, startTransition] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (created) heading.current?.focus();
  }, [created]);

  const name = typedName ?? suggestOrgName(fullName);
  const nameProblem = name === "" ? null : orgNameError(name);
  const ready = orgFullNameError(fullName.trim()) === null && orgNameError(name) === null;

  function submit() {
    if (!ready || pending) return;
    setError(null);
    startTransition(async () => {
      try {
        const res = await onCreate(name, fullName.trim());
        if ("error" in res) setError(ERRORS[res.error] ?? res.error);
        else setCreated(res);
      } catch {
        setError("The console couldn't be reached. Check whether it was created before trying again.");
      }
    });
  }

  if (created) {
    return (
      <div className="space-y-4">
        <h1
          ref={heading}
          tabIndex={-1}
          className="break-words text-xl font-semibold tracking-tight focus-visible:outline-none"
        >
          {created.name} is ready
        </h1>
        <OneTimeKey
          filename={created.validator}
          privateKey={created.privateKey}
          label={`Private key for ${created.validator}`}
          hint={`It belongs to ${created.validator}, which lets new nodes register themselves.`}
          next={
            created.member === false ? undefined : (
              <Link href={`/orgs/${encodeURIComponent(created.name)}`} className={buttonClass()}>
                Open {created.name}
              </Link>
            )
          }
        />
        <p className="text-sm text-muted">
          Bootstrapping nodes from the console or the command line doesn&apos;t need this key.
        </p>
        {created.member === false && (
          <p className="text-sm text-muted">
            The server didn&apos;t add you to {created.name}, so you can&apos;t open it yet. Ask a
            server administrator to add you.{" "}
            <Link href="/orgs" className="text-link underline">
              Back to organizations
            </Link>
          </p>
        )}
      </div>
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <Link href="/orgs" className="inline-block pb-1 text-sm text-link hover:underline">
        ← Organizations
      </Link>
      <h1 className="text-2xl font-semibold leading-8 tracking-tight">New organization</h1>
      <Section title="Details">
        <div className="space-y-1.5">
          <label htmlFor={`${id}-full`} className="block text-sm text-muted">
            Display name
          </label>
          <Input
            id={`${id}-full`}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
            autoComplete="off"
            aria-describedby={`${id}-full-hint`}
          />
          <p id={`${id}-full-hint`} className="text-xs text-muted">
            What people see.
          </p>
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${id}-name`} className="block text-sm text-muted">
            Short name
          </label>
          <Input
            id={`${id}-name`}
            value={name}
            onChange={(e) => setTypedName(e.target.value)}
            required
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={nameProblem ? true : undefined}
            aria-describedby={`${id}-name-hint${nameProblem ? ` ${id}-name-error` : ""}`}
            className="font-mono"
          />
          <p id={`${id}-name-hint`} className="text-xs text-muted">
            Used in URLs and client settings. Lowercase letters, digits, hyphens and underscores.
          </p>
          {nameProblem && (
            <p id={`${id}-name-error`} role="alert" className="text-sm text-danger">
              {nameProblem}
            </p>
          )}
        </div>
      </Section>
      <p className="text-sm text-muted">
        You&apos;ll be its first admin. You can invite others from its Members page.
      </p>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Link href="/orgs" className={buttonClass("secondary")}>
          Cancel
        </Link>
        <Button type="submit" disabled={!ready || pending}>
          {pending ? "Creating…" : "Create organization"}
        </Button>
      </div>
    </form>
  );
}
