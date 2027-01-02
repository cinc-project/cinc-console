// Pure: what differs between two nodes.

import { compareVersions } from "./fleet";
import { leaves, mergeAttributes } from "./merge-attributes";
import { nodeFacts, osName, type NodeFacts } from "./node-facts";
import {
  compareAttributes,
  diffRunList,
  type AttributeChange,
  type LockedAttribute,
  type RunListLine,
} from "./policy-lock";

export type NodeCookbook = {
  name: string;
  from: string | null;
  to: string | null;
  /** Which side ran the older one; null when they match or only one ran it. */
  older: "from" | "to" | null;
};

export type NodeBasic = { label: string; from: string | null; to: string | null; mono?: boolean };

export type NodeComparison = {
  basics: NodeBasic[];
  tags: { from: string[]; to: string[]; same: boolean };
  runList: RunListLine[];
  cookbooks: NodeCookbook[];
  attributes: AttributeChange[];
  /** Attributes set to one value on both. */
  sameAttributes: LockedAttribute[];
};

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * The attributes cookbooks, roles, environments and people set, as the client
 * sees them. What Ohai reports (`automatic`) is left out: it differs between
 * any two machines, and the facts worth comparing are in the basics. Tags have
 * their own row.
 */
function settings(data: unknown): LockedAttribute[] {
  const node = isRecord(data) ? data : {};
  return leaves(
    mergeAttributes({ default: node.default, normal: node.normal, override: node.override }),
  )
    .filter((l) => l.path.join(".") !== "tags")
    .map((l) => ({
      path: l.path.map((k) => (k.includes(".") || k === "" ? JSON.stringify(k) : k)).join("."),
      // One merged view, so the level says nothing here.
      level: "default",
      value: l.value,
    }));
}

const BASICS: [string, (f: NodeFacts) => string | null, boolean?][] = [
  ["Environment", (f) => f.environment],
  ["Policy", (f) => f.policyName],
  ["Policy group", (f) => f.policyGroup],
  ["Platform", osName],
  ["Kernel", (f) => f.kernelRelease, true],
  ["Cinc Client", (f) => f.clientVersion, true],
];

export function compareNodes(a: unknown, b: unknown): NodeComparison {
  const [from, to] = [nodeFacts(a), nodeFacts(b)];
  const tags = [from, to].map((f) => [...f.tags].sort((x, y) => x.localeCompare(y)));
  const [fromSettings, toSettings] = [settings(a), settings(b)];
  const attributes = compareAttributes(fromSettings, toSettings);
  const differs = new Set(attributes.map((c) => c.path));
  return {
    basics: BASICS.map(([label, read, mono]) => ({
      label,
      from: read(from),
      to: read(to),
      mono,
    })).filter((row) => row.from !== null || row.to !== null),
    tags: { from: tags[0], to: tags[1], same: tags[0].join("\n") === tags[1].join("\n") },
    runList: diffRunList(from.runList, to.runList),
    cookbooks: [
      ...new Set([...Object.keys(from.cookbookVersions), ...Object.keys(to.cookbookVersions)]),
    ]
      .sort((x, y) => x.localeCompare(y))
      .map((name) => {
        const [x, y] = [from, to].map((f) =>
          Object.hasOwn(f.cookbookVersions, name) ? f.cookbookVersions[name] : null,
        );
        const order = x && y ? compareVersions(x, y) : 0;
        return { name, from: x, to: y, older: order === 0 ? null : order < 0 ? "from" : "to" };
      }),
    attributes,
    sameAttributes: fromSettings.filter((s) => !differs.has(s.path)),
  };
}
