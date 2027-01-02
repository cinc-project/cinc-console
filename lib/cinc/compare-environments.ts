// Pure: two environments side by side, by the cookbook version each would give
// its nodes now.

import { compareVersions } from "./fleet";
import { compareAttributes, flattenAttributes, type AttributeChange } from "./policy-lock";

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export type EnvironmentSide = {
  name: string;
  /** The environment object. */
  data: unknown;
  /** Cookbook name to the newest version it allows. */
  versions: Map<string, string>;
};

export type VersionInEnvironment = { version: string | null; pin: string | null };

export type CookbookDifference =
  /** `to` gets an older, newer, or no version. */
  | "older"
  | "newer"
  | "missing-from"
  | "missing-to"
  /** The same version today, but not held the same way. */
  | "unpinned-from"
  | "unpinned-to"
  | "unpinned-both"
  | "pin"
  | "same";

export type EnvironmentCookbook = {
  name: string;
  from: VersionInEnvironment;
  to: VersionInEnvironment;
  difference: CookbookDifference;
};

/** Differences worth acting on come first. */
const ORDER: CookbookDifference[] = [
  "missing-to",
  "missing-from",
  "older",
  "newer",
  "unpinned-to",
  "unpinned-from",
  "pin",
  "unpinned-both",
  "same",
];

function difference(from: VersionInEnvironment, to: VersionInEnvironment): CookbookDifference {
  if (to.version === null && from.version !== null) return "missing-to";
  if (from.version === null && to.version !== null) return "missing-from";
  const order = compareVersions(to.version ?? "0", from.version ?? "0");
  if (order !== 0) return order < 0 ? "older" : "newer";
  if (from.pin === null && to.pin === null) return "unpinned-both";
  if (to.pin === null) return "unpinned-to";
  if (from.pin === null) return "unpinned-from";
  return from.pin.replace(/\s+/g, "") === to.pin.replace(/\s+/g, "") ? "same" : "pin";
}

export type EnvironmentComparison = {
  cookbooks: EnvironmentCookbook[];
  /** Cookbooks whose next upload `to`'s nodes would pick up at once. */
  unpinned: string[];
  attributes: AttributeChange[];
};

export function compareEnvironments(
  from: EnvironmentSide,
  to: EnvironmentSide,
): EnvironmentComparison {
  const side = (env: EnvironmentSide) => {
    const data = isRecord(env.data) ? env.data : {};
    const pins = isRecord(data.cookbook_versions) ? data.cookbook_versions : {};
    return (name: string): VersionInEnvironment => {
      const pin = Object.hasOwn(pins, name) ? pins[name] : null;
      return {
        version: env.versions.get(name) ?? null,
        pin: typeof pin === "string" && pin !== "" ? pin : null,
      };
    };
  };
  const [inFrom, inTo] = [side(from), side(to)];
  const cookbooks = [...new Set([...from.versions.keys(), ...to.versions.keys()])]
    .map((name): EnvironmentCookbook => {
      const [a, b] = [inFrom(name), inTo(name)];
      return { name, from: a, to: b, difference: difference(a, b) };
    })
    .sort(
      (a, b) =>
        ORDER.indexOf(a.difference) - ORDER.indexOf(b.difference) || a.name.localeCompare(b.name),
    );
  const attributes = (env: EnvironmentSide) => {
    const data = isRecord(env.data) ? env.data : {};
    return [
      ...flattenAttributes(data.default_attributes, "default"),
      ...flattenAttributes(data.override_attributes, "override"),
    ];
  };
  return {
    cookbooks,
    unpinned: cookbooks.filter((c) => c.to.version !== null && c.to.pin === null).map((c) => c.name),
    attributes: compareAttributes(attributes(from), attributes(to)),
  };
}
