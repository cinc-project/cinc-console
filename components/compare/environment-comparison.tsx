import Link from "next/link";
import { Badge } from "@/components/details/primitives";
import { buttonClass } from "@/components/ui/button";
import { Cell, DataTable } from "@/components/ui/data-table";
import { Section } from "@/components/ui/section";
import { WarningBox } from "@/components/ui/warning-box";
import { count, list } from "@/lib/wording";
import type {
  CookbookDifference,
  EnvironmentComparison,
  VersionInEnvironment,
} from "@/lib/cinc/compare-environments";
import { AttributeChanges } from "./attribute-changes";

function describe(
  difference: CookbookDifference,
  from: string,
  to: string,
): { tone: "warn" | "danger" | "muted"; label: string } {
  switch (difference) {
    case "missing-to":
      return { tone: "danger", label: `No version allowed in ${to}` };
    case "missing-from":
      return { tone: "danger", label: `No version allowed in ${from}` };
    case "older":
      return { tone: "warn", label: `Older in ${to}` };
    case "newer":
      return { tone: "warn", label: `Newer in ${to}` };
    case "unpinned-to":
      return { tone: "warn", label: `Not pinned in ${to}` };
    case "unpinned-from":
      return { tone: "warn", label: `Not pinned in ${from}` };
    case "pin":
      return { tone: "muted", label: "Different pin" };
    case "unpinned-both":
      return { tone: "muted", label: "Not pinned in either" };
    case "same":
      return { tone: "muted", label: "Same" };
  }
}

function Side({ version, pin }: VersionInEnvironment) {
  return (
    <>
      {version === null ? (
        <span className="text-muted">None</span>
      ) : (
        <span className="font-mono">{version}</span>
      )}
      <span className="block text-xs text-muted">{pin === null ? "Not pinned" : `Pinned ${pin}`}</span>
    </>
  );
}

/** What nodes in `to` get that nodes in `from` don't, and what could change it. */
export function EnvironmentComparisonView({
  comparison,
  from,
  to,
  showSame,
  showSameHref,
  hideSameHref,
}: {
  comparison: EnvironmentComparison;
  from: string;
  to: string;
  showSame: boolean;
  showSameHref: string;
  hideSameHref: string;
}) {
  const { cookbooks, unpinned, attributes } = comparison;
  const same = cookbooks.filter((c) => c.difference === "same").length;
  const shown = showSame ? cookbooks : cookbooks.filter((c) => c.difference !== "same");
  // One environment on both sides would name the same column twice.
  const toHeading = to === from ? `${to} (to)` : to;
  return (
    <div className="space-y-4">
      {unpinned.length > 0 && (
        <WarningBox
          title={`The next upload of ${
            unpinned.length > 3 ? `any of ${unpinned.length} cookbooks` : list(unpinned).replace(" and ", " or ")
          } goes straight to ${to}`}
        >
          <p>
            {unpinned.length === 1
              ? "It isn't pinned there"
              : unpinned.length === 2
                ? "Neither is pinned there"
                : "None of them is pinned there"}
            , so nodes take the newest version on their next run.
          </p>
        </WarningBox>
      )}
      <Section
        title="Cookbooks"
        description="The version each environment's nodes would get right now."
        action={
          same > 0 && (
            <Link
              href={showSame ? hideSameHref : showSameHref}
              scroll={false}
              className={buttonClass("link")}
            >
              {showSame ? "Show only differences" : `Show the ${same} that ${same === 1 ? "matches" : "match"}`}
            </Link>
          )
        }
      >
        <p role="status" className="sr-only">
          {count(cookbooks.length - same, "cookbook difference")}, {count(attributes.length, "attribute difference")}
        </p>
        {shown.length === 0 ? (
          <p className="text-sm text-muted">No differences.</p>
        ) : (
          <DataTable
            caption="Cookbook versions"
            columns={[
              { label: "Cookbook", className: "w-[22%]" },
              { label: `${from} gets`, className: "w-[24%]" },
              { label: `${toHeading} gets`, className: "w-[24%]" },
              { label: "Difference" },
            ]}
          >
            {shown.map((c) => {
              const { tone, label } = describe(c.difference, from, to);
              return (
                <tr key={c.name}>
                  <Cell header mono className="break-all">
                    {c.name}
                  </Cell>
                  <Cell>
                    <Side {...c.from} />
                  </Cell>
                  <Cell>
                    <Side {...c.to} />
                  </Cell>
                  <Cell>
                    <Badge tone={tone}>{label}</Badge>
                  </Cell>
                </tr>
              );
            })}
          </DataTable>
        )}
      </Section>
      <Section title="Attributes">
        {attributes.length === 0 ? (
          <p className="text-sm text-muted">No differences.</p>
        ) : (
          <AttributeChanges changes={attributes} from={from} to={to} changeLabel="Difference" />
        )}
      </Section>
      <p className="text-sm text-muted">
        Nodes that use a policy take their versions from the policy and ignore these pins.
      </p>
    </div>
  );
}
