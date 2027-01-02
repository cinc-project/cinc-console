import Link from "next/link";
import { CommandSnippet } from "@/components/command-snippet";
import { EmptyState } from "@/components/empty-state";
import { NodesIllustration } from "@/components/illustrations";
import { buttonClass } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";

/** The nodes page of an org without nodes: how to get the first one. */
export function NoNodes({
  createHref,
  bootstrapHref,
  header = true,
}: {
  createHref: string;
  bootstrapHref: string;
  header?: boolean;
}) {
  return (
    <div className="space-y-4">
      {header && (
        <PageHeader kind="nodes" title="Nodes" description="Every machine Cinc manages in this organization." />
      )}
      <EmptyState
        illustration={<NodesIllustration />}
        title="No nodes yet"
        actions={
          <>
            <Link href={bootstrapHref} className={buttonClass("primary")}>
              Bootstrap a node
            </Link>
            <CommandSnippet
              commands={{
                cinc: ["cinc node bootstrap HOST --ssh-user USER --node-name NAME"],
                knife: ["knife bootstrap HOST -U USER --sudo -N NAME"],
              }}
              notes={{
                cinc: (
                  <>
                    First time on this workstation? Run{" "}
                    <code className="font-mono">cinc config create</code> to
                    save your server URL and key.
                  </>
                ),
                knife: (
                  <>
                    First time on this workstation? Run{" "}
                    <code className="font-mono">knife configure</code>.
                  </>
                ),
              }}
            />
            <Link href={createHref} className="text-sm text-link hover:underline">
              Or create a node record by hand
            </Link>
          </>
        }
      >
        A node is any machine the Cinc client manages. Bootstrap one over SSH
        and it registers itself here, with its health and client version.
      </EmptyState>
    </div>
  );
}
