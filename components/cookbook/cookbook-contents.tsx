import type { ReactNode } from "react";
import Link from "next/link";
import { Section } from "@/components/ui/section";
import { platformName } from "@/lib/platform-name";
import { cn } from "@/lib/utils";
import type { FileContents } from "@/lib/cinc/cookbook-file";
import type { CookbookManifest, ManifestFile } from "@/lib/cinc/cookbook-manifest";
import { CopyText } from "./copy-text";

function size(bytes: number): string {
  return bytes < 1024 ? `${bytes} bytes` : `${Math.round(bytes / 1024).toLocaleString("en-US")} KB`;
}

/** What to say instead of the contents, or null when there are some. */
function why(contents: FileContents): string | null {
  if ("error" in contents) return contents.error;
  if ("tooLarge" in contents)
    return contents.bytes === null
      ? "This file is too large to show here."
      : `This file is ${size(contents.bytes)}, too large to show here.`;
  if ("binary" in contents) return `This is a binary file (${size(contents.bytes)}).`;
  return contents.text === "" ? "This file is empty." : null;
}

function Constraints({
  items,
  empty,
  mono = false,
}: {
  items: { name: string; constraint: string }[];
  empty: string;
  mono?: boolean;
}) {
  if (items.length === 0) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <ul className="space-y-3 text-sm">
      {items.map((d) => (
        <li key={d.name} className="flex justify-between gap-3">
          <span className={cn("min-w-0 break-all", mono && "font-mono")}>{d.name}</span>
          <span className={cn("shrink-0", d.constraint === "Any version" ? "text-muted" : "font-mono")}>
            {d.constraint}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** One cookbook version: what it offers and needs, and its source, read-only. */
export function CookbookContents({
  manifest,
  file,
  contents,
  fileHref,
  usedBy,
}: {
  manifest: CookbookManifest;
  /** The open file. */
  file: ManifestFile | undefined;
  contents: FileContents | null;
  fileHref: (path: string) => string;
  usedBy?: ReactNode;
}) {
  const folders = [...new Set(manifest.files.map((f) => f.folder))];
  const message = contents && why(contents);
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-3">
        <Section title="Recipes">
          {manifest.recipes.length === 0 ? (
            <p className="text-sm text-muted">No recipes.</p>
          ) : (
            <ul className="space-y-2">
              {manifest.recipes.map((r) => (
                <li key={r} className="flex items-center justify-between gap-3 text-sm">
                  <span className="min-w-0 break-all font-mono">{r}</span>
                  <CopyText value={`recipe[${r}]`} label={`Copy recipe[${r}]`} />
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Depends on">
          <Constraints items={manifest.dependencies} empty="No other cookbooks." mono />
        </Section>
        <Section title="Supports">
          <Constraints
            items={manifest.platforms.map((p) => ({ ...p, name: platformName(p.name) }))}
            empty="No platforms listed."
          />
        </Section>
      </div>

      {usedBy}

      <Section title="Files">
        {manifest.files.length === 0 ? (
          <p className="text-sm text-muted">This version has no files.</p>
        ) : (
          <div className="overflow-hidden rounded-md border border-border md:grid md:grid-cols-[12.5rem_minmax(0,1fr)]">
            <nav
              aria-label="Files"
              className="max-h-64 overflow-y-auto bg-surface-2 py-2 text-sm max-md:border-b max-md:border-border md:max-h-[40rem]"
            >
              {folders.map((folder) => (
                <div key={folder} className="mb-1">
                  {folder && <h3 className="px-3 py-1 text-xs text-muted">{folder}</h3>}
                  <ul>
                    {manifest.files
                      .filter((f) => f.folder === folder)
                      .map((f) => (
                        <li key={f.path}>
                          <Link
                            href={fileHref(f.path)}
                            scroll={false}
                            aria-current={f.path === file?.path ? "true" : undefined}
                            className={cn(
                              "block break-all px-5 py-1.5 font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-link",
                              f.path === file?.path
                                ? "bg-primary/30 text-link"
                                : "text-text hover:text-link",
                            )}
                          >
                            {f.label}
                          </Link>
                        </li>
                      ))}
                  </ul>
                </div>
              ))}
            </nav>
            {file && (
              <div className="min-w-0 bg-bg">
                <div className="flex min-h-12 items-center justify-between gap-3 border-b border-border px-4 py-1.5">
                  <h3 className="min-w-0 break-all font-mono text-sm">{file.path}</h3>
                  {contents && "text" in contents && !message && (
                    <CopyText value={contents.text} label={`Copy ${file.path}`} />
                  )}
                </div>
                {message !== null || !contents || !("text" in contents) ? (
                  <p role="status" className="p-4 text-sm text-muted">
                    {message}
                  </p>
                ) : (
                  <pre
                    tabIndex={0}
                    role="region"
                    aria-label={`Contents of ${file.path}`}
                    className="max-h-[36rem] overflow-auto p-4 font-mono text-sm leading-[1.375rem] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-link"
                  >
                    {contents.text}
                  </pre>
                )}
              </div>
            )}
          </div>
        )}
      </Section>
    </div>
  );
}
