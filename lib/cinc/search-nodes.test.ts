// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";
import { CincError } from "./errors";

const { partialSearch, searchTotal, listPolicyGroups, fetchSigning } = vi.hoisted(() => ({
  partialSearch: vi.fn(),
  searchTotal: vi.fn(),
  listPolicyGroups: vi.fn(),
  fetchSigning: vi.fn(),
}));
vi.mock("./search", () => ({ partialSearch, searchTotal }));
vi.mock("./policy-groups", () => ({ listPolicyGroups }));
vi.mock("./signing-activity", () => ({ fetchSigning }));

import { nodesCsv, searchNodes, type FoundNode } from "./search-nodes";

const NOW = 1_800_000_000_000;
const row = { policy_group: "production", policy_name: "web", ohai_time: NOW / 1000 - 60 };
const all = { text: "", filters: [], query: null };

beforeEach(() => {
  partialSearch.mockReset().mockResolvedValue([
    { ...row, name: "on", policy_revision: "a" },
    { ...row, name: "late", policy_revision: "old" },
    { ...row, name: "gone", policy_revision: "a", ohai_time: NOW / 1000 - 90000 },
  ]);
  searchTotal.mockReset().mockResolvedValue(128);
  listPolicyGroups
    .mockReset()
    .mockResolvedValue([{ name: "production", policies: [{ policy: "web", revision: "a" }] }]);
  fetchSigning.mockReset().mockResolvedValue(null);
});

test("works out each node's status", async () => {
  const res = await searchNodes("alice", "acme", all, NOW);
  expect("nodes" in res && res.nodes.map((n) => [n.name, n.status])).toEqual([
    ["on", "ok"],
    ["late", "behind"],
    ["gone", "missing"],
  ]);
  expect(res).toMatchObject({ total: 3 });
  expect(searchTotal).not.toHaveBeenCalled();
});

test("marks nodes with nothing to run, but not Policyfile nodes", async () => {
  partialSearch.mockResolvedValue([
    { name: "bare", run_list: [] },
    { name: "listed", run_list: ["recipe[ntp]"] },
    { ...row, name: "policy", run_list: [] },
    { name: "unknown" },
  ]);
  const res = await searchNodes("alice", "acme", all, NOW);
  expect("nodes" in res && res.nodes.filter((n) => n.emptyRunList).map((n) => n.name)).toEqual(["bare"]);
});

test("filters by status after the search, and counts the whole org", async () => {
  const res = await searchNodes(
    "alice",
    "acme",
    { text: "", query: "policy_name:web", filters: [{ key: "status", value: "behind" }] },
    NOW,
  );
  expect(partialSearch.mock.calls[0][4]).toBe("policy_name:web");
  expect(res).toMatchObject({ total: 128, nodes: [{ name: "late" }] });
});

test("tells a bad query from other failures", async () => {
  partialSearch.mockRejectedValueOnce(new CincError(400, "bad query"));
  await expect(searchNodes("alice", "acme", all, NOW)).resolves.toEqual({ invalid: true });
  partialSearch.mockRejectedValueOnce(new CincError(403, "no"));
  await expect(searchNodes("alice", "acme", all, NOW)).resolves.toEqual({ error: "forbidden" });
});

test("quotes CSV fields and defuses formulas", () => {
  const node: FoundNode = {
    name: "web01",
    status: "ok",
    environment: '=HYPERLINK("http://x")',
    policyGroup: "a,b",
    policyName: null,
    revision: null,
    emptyRunList: false,
    ip: null,
    platform: null,
    platformVersion: null,
    clientVersion: null,
    ohaiTime: NOW / 1000,
    lastContact: null,
  };
  const [head, line, end] = nodesCsv([node]).split("\r\n");
  expect(head).toMatch(/^name,status,environment,/);
  expect(line).toBe(
    `web01,ok,"'=HYPERLINK(""http://x"")","a,b",,,,,,,${new Date(NOW).toISOString()},`,
  );
  expect(end).toBe("");
});
