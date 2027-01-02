// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";
import { CincError } from "./errors";

const { partialSearch, searchTotal, cincRequest } = vi.hoisted(() => ({
  partialSearch: vi.fn(),
  searchTotal: vi.fn(),
  cincRequest: vi.fn(),
}));
vi.mock("./search", () => ({ partialSearch, searchTotal }));
vi.mock("./client", () => ({ cincRequest }));

import { cookbookUsage, dependentsOf, environmentUsage, roleUsage, versionStanding } from "./used-by";

beforeEach(() => [partialSearch, searchTotal, cincRequest].forEach((f) => f.mockReset()));

test("a role is used by nodes, by environment, and by roles that list it", async () => {
  partialSearch.mockImplementation(async (_u, _o, index) =>
    index === "node"
      ? [{ env: "ci" }, { env: "production" }, { env: "production" }, {}]
      : [
          { name: "app", run_list: ["role[base]"] },
          { name: "db", run_list: [], env_run_lists: { production: ["role[base]"] } },
          { name: "other", run_list: ["role[base-extra]"] },
          { name: "base", run_list: ["role[base]"] },
        ],
  );
  expect(await roleUsage("anna", "acme", "base")).toEqual({
    nodes: {
      total: 4,
      environments: [
        { name: "production", count: 2 },
        { name: "_default", count: 1 },
        { name: "ci", count: 1 },
      ],
    },
    roles: ["app", "db"],
  });
});

test("what can't be read is null, not zero", async () => {
  partialSearch.mockRejectedValue(new CincError(403, "no"));
  searchTotal.mockRejectedValue(new CincError(403, "no"));
  expect(await roleUsage("bob", "acme", "base")).toEqual({ nodes: null, roles: null });
  expect(await environmentUsage("bob", "acme", "production")).toBeNull();
});

test("counts an environment's nodes, and those on a policy", async () => {
  searchTotal.mockImplementation(async (_u, _o, _i, q: string) => (q.includes("policy_name") ? 50 : 108));
  expect(await environmentUsage("anna", "acme", "production")).toEqual({ total: 108, withPolicy: 50 });
});

const universe = {
  openssl: { "8.6.2": { dependencies: {} } },
  nginx: {
    "9.0.0": { dependencies: { openssl: ">= 7.0" } },
    "12.4.1": { dependencies: { openssl: ">= 8.0" } },
    "1.0.0": { dependencies: {} },
  },
  legacy: { "2.0.0": { dependencies: {} }, "1.0.0": { dependencies: { openssl: "~> 7.0" } } },
};

test("finds dependent cookbooks, with what the newest version needs", () => {
  expect(dependentsOf(universe, "openssl")).toEqual([
    { name: "legacy", versions: 1, of: 2, constraint: null },
    { name: "nginx", versions: 2, of: 3, constraint: ">= 8.0" },
  ]);
  expect(dependentsOf(null, "openssl")).toEqual([]);
});

test("reads environment pins and nodes", async () => {
  cincRequest.mockResolvedValueOnce(universe);
  partialSearch.mockResolvedValueOnce([
    { name: "staging", pins: { openssl: "~> 8.6" } },
    { name: "ci", pins: { nginx: "= 1.0.0" } },
    { name: "odd", pins: null },
  ]);
  searchTotal.mockResolvedValueOnce(2);
  const usage = await cookbookUsage("anna", "acme", "openssl", "8.6.2");
  expect(usage.pins).toEqual([{ environment: "staging", constraint: "~> 8.6" }]);
  expect(usage.nodes).toBe(2);
});

test("works out what only one version satisfies", () => {
  const usage = {
    dependents: [{ name: "nginx", versions: 1, of: 1, constraint: ">= 8.0" }],
    pins: [{ environment: "staging", constraint: "~> 7.1" }],
  };
  const standing = versionStanding("8.6.2", ["8.6.2", "7.1.0"], usage);
  expect(standing.stranded).toEqual({ cookbooks: ["nginx"], environments: [] });
  expect(standing.unsatisfied).toEqual({ cookbooks: [], environments: ["staging"] });
  expect(standing.satisfying).toBe(0);
});
