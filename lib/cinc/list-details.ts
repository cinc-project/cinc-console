import "server-only";
import { dataBags } from "./databags";
import { safeGet } from "./safe-get";
import { partialSearch } from "./search";

/**
 * The extra columns of the list pages. Each returns null when it can't be
 * read, so a list can leave the column out instead of showing a wrong 0.
 */

type Row = Record<string, unknown>;
const text = (v: unknown) => (typeof v === "string" ? v : "");

async function search(user: string, org: string, index: string, keys: Record<string, string[]>) {
  const res = await safeGet(() => partialSearch<Row>(user, org, index, keys));
  return "data" in res ? res.data : null;
}

export async function roleSummaries(user: string, org: string) {
  const rows = await search(user, org, "role", {
    name: ["name"],
    description: ["description"],
    run_list: ["run_list"],
  });
  return (
    rows &&
    new Map(
      rows.map((r) => [
        text(r.name),
        {
          description: text(r.description),
          entries: Array.isArray(r.run_list) ? r.run_list.length : 0,
        },
      ]),
    )
  );
}

export async function environmentSummaries(user: string, org: string) {
  const rows = await search(user, org, "environment", {
    name: ["name"],
    description: ["description"],
    cookbook_versions: ["cookbook_versions"],
  });
  return (
    rows &&
    new Map(
      rows.map((r) => [
        text(r.name),
        {
          description: text(r.description),
          pins: Object.keys((r.cookbook_versions as Row | null) ?? {}).length,
        },
      ]),
    )
  );
}

async function countNodes(user: string, org: string, key: string) {
  const rows = await search(user, org, "node", { value: [key] });
  if (!rows) return null;
  const counts = new Map<string, number>();
  for (const r of rows) {
    const value = text(r.value);
    if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return counts;
}

export const nodesByEnvironment = (user: string, org: string) =>
  countNodes(user, org, "chef_environment");
export const nodesByPolicy = (user: string, org: string) => countNodes(user, org, "policy_name");

/** Counting a bag's items takes a request for each bag, so not for long lists. */
export const MAX_COUNTED_BAGS = 50;

export async function bagSizes(user: string, org: string, bags: string[]) {
  if (bags.length > MAX_COUNTED_BAGS) return null;
  const sizes = await Promise.all(
    bags.map(async (bag) => {
      const res = await safeGet(() => dataBags.listItems(user, org, bag));
      return [bag, "data" in res ? Object.keys(res.data).length : null] as const;
    }),
  );
  return new Map(sizes);
}
