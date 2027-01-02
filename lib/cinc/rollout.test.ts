import { expect, test } from "vitest";
import type { SigningActivity } from "./activity";
import { orderRevisions, revisionUse, rolloutOf, type PolicyNode } from "./rollout";

const NOW = Date.UTC(2027, 0, 1, 12);
const HOUR = 3_600_000;
const node = (name: string, revision: string | null, hoursAgo: number | null): PolicyNode => ({
  name,
  policyName: "web-app",
  policyGroup: "production",
  revision,
  ohaiTime: hoursAgo === null ? null : (NOW - hoursAgo * HOUR) / 1000,
});
const nodes = [
  node("a-on", "new", 0.5),
  node("b-waiting", "old", 0.7),
  node("c-failing", "old", 20),
  node("d-offline", "older", 200),
  node("e-never", null, null),
];
const seen = (hoursAgo: number | null) => ({
  version: "1.3",
  lastSigned: hoursAgo === null ? null : NOW - hoursAgo * HOUR,
});
const signing: SigningActivity = {
  since: NOW - 300 * HOUR,
  clients: new Map([
    ["a-on", seen(0.5)],
    ["b-waiting", seen(0.7)],
    ["c-failing", seen(0.1)],
    ["d-offline", seen(200)],
    ["e-never", seen(null)],
  ]),
};

test("counts nodes on the pin and explains the rest", () => {
  const r = rolloutOf(nodes, "new", signing, NOW);
  expect(r).toMatchObject({
    total: 5,
    on: 1,
    other: 3,
    none: 1,
    behindTotal: 4,
    behind: { waiting: 1, failing: 1, offline: 2, missing: 0 },
    hasContact: true,
  });
  expect(r.rows.map((n) => [n.name, n.state])).toEqual([
    ["b-waiting", "waiting"],
    ["c-failing", "failing"],
    ["d-offline", "offline"],
    ["e-never", "offline"],
    ["a-on", "on"],
  ]);
});

test("without signing data, silent nodes are missing", () => {
  const r = rolloutOf(nodes, "new", null, NOW);
  expect(r.behind).toEqual({ waiting: 1, failing: 0, offline: 0, missing: 3 });
  expect(r.hasContact).toBe(false);
});

test("an empty group has nothing behind", () => {
  expect(rolloutOf([], "new", null, NOW)).toMatchObject({ total: 0, on: 0, behindTotal: 0 });
});

test("orders revisions pinned first, then by use, then by id", () => {
  const use = revisionUse(nodes);
  expect([...use]).toEqual([["new", 1], ["old", 2], ["older", 1]]);
  expect(
    orderRevisions(["unused-b", "old", "older", "unused-a", "new"], new Map([["new", ["qa"]]]), use),
  ).toEqual(["new", "old", "older", "unused-a", "unused-b"]);
});
