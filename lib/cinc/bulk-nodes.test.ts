// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";
import { CincError } from "./errors";

const { get, update, remove, paired } = vi.hoisted(() => ({
  get: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  paired: vi.fn(),
}));
vi.mock("./resource", () => ({ makeResource: () => ({ get, update, remove }) }));
vi.mock("./paired-client", () => ({ deletePairedClient: paired }));

import { bulkNodes, parseNames, parseOperation } from "./bulk-nodes";

beforeEach(() => [get, update, remove, paired].forEach((f) => f.mockReset()));
const run = (names: string[], op: Parameters<typeof bulkNodes>[3]) => bulkNodes("anna", "acme", names, op);

test("one failure doesn't stop the rest, and results keep their order", async () => {
  remove.mockImplementation(async (_u, _o, name) => {
    if (name === "b") throw new CincError(403, "no");
  });
  expect(await run(["a", "b", "c"], { kind: "delete", alsoClients: false })).toEqual([
    { name: "a", done: true },
    { name: "b", error: "forbidden" },
    { name: "c", done: true },
  ]);
  expect(paired).not.toHaveBeenCalled();
});

test("a node that's already gone still has its client deleted", async () => {
  remove.mockRejectedValue(new CincError(404, "gone"));
  paired.mockResolvedValueOnce(null).mockResolvedValueOnce("validator");
  expect(await run(["a", "v"], { kind: "delete", alsoClients: true })).toEqual([
    { name: "a", done: true },
    { name: "v", clientKept: "validator" },
  ]);
});

test("adds a tag to the node as it is now, and skips one that has it", async () => {
  get
    .mockResolvedValueOnce({ name: "a", normal: { app: 1, tags: ["x"] }, automatic: { up: 2 } })
    .mockResolvedValueOnce({ name: "b", normal: { tags: ["canary"] } });
  expect(await run(["a", "b"], { kind: "add-tag", tag: "canary" })).toEqual([
    { name: "a", done: true },
    { name: "b", unchanged: true },
  ]);
  expect(update).toHaveBeenCalledExactlyOnceWith("anna", "acme", "a", {
    name: "a",
    normal: { app: 1, tags: ["x", "canary"] },
    automatic: { up: 2 },
  });
});

test("moves nodes, but not ones that use a policy", async () => {
  get
    .mockResolvedValueOnce({ name: "a", chef_environment: "production" })
    .mockResolvedValueOnce({ name: "b", chef_environment: "production", policy_name: "web" });
  expect(await run(["a", "b"], { kind: "move", environment: "_default" })).toEqual([
    { name: "a", done: true },
    { name: "b", skipped: "policy" },
  ]);
  expect(update).toHaveBeenCalledTimes(1);
});

test("works on a few nodes at a time", async () => {
  let now = 0;
  let most = 0;
  remove.mockImplementation(async () => {
    most = Math.max(most, ++now);
    await new Promise((r) => setTimeout(r, 1));
    now--;
  });
  await run(Array.from({ length: 25 }, (_, i) => `n${i}`), { kind: "delete", alsoClients: false });
  expect(most).toBe(5);
});

test("rebuilds operations from the browser field by field", () => {
  expect(parseOperation({ kind: "delete", alsoClients: "yes", x: 1 })).toEqual({
    kind: "delete",
    alsoClients: false,
  });
  expect(parseOperation({ kind: "add-tag", tag: " a " })).toEqual({ kind: "add-tag", tag: "a" });
  for (const bad of [
    null,
    "delete",
    {},
    { kind: "drop" },
    { kind: "add-tag", tag: {} },
    { kind: "move", environment: "../x" },
    { kind: "move", environment: ["production"] },
  ])
    expect(parseOperation(bad)).toBeNull();
});

test("accepts one batch of names", () => {
  expect(parseNames(["a", "a", "b"])).toEqual(["a", "b"]);
  for (const bad of [[], "a", ["a", 1], Array(26).fill("a")]) expect(parseNames(bad)).toBeNull();
});
