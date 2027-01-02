// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";
import { CincError } from "./errors";

const { cincRequest, getPolicyRevision, getPolicyGroup, listPolicyGroupNodes } = vi.hoisted(() => ({
  cincRequest: vi.fn(),
  getPolicyRevision: vi.fn(),
  getPolicyGroup: vi.fn(),
  listPolicyGroupNodes: vi.fn(),
}));
vi.mock("./client", () => ({ cincRequest }));
vi.mock("./policies", () => ({ getPolicyRevision }));
vi.mock("./policy-groups", async (original) => ({
  ...(await original<typeof import("./policy-groups")>()),
  getPolicyGroup,
  listPolicyGroupNodes,
}));

import { previewPromotion, promotePolicy } from "./promote";

const NOW = 1_800_000_000_000;
const VERSIONS: Record<string, string> = { a: "1.0.0", b: "1.1.0" };
const lock = (version: string) => ({
  name: "web-app",
  revision_id: version,
  run_list: ["recipe[web::default]"],
  cookbook_locks: { web: { version: VERSIONS[version] ?? "0.1.0", identifier: version } },
});

beforeEach(() => {
  cincRequest.mockReset().mockResolvedValue({});
  getPolicyGroup.mockReset().mockResolvedValue({ policies: { "web-app": { revision_id: "a" } } });
  getPolicyRevision.mockReset().mockImplementation(async (_u, _o, _p, rev: string) => lock(rev));
  listPolicyGroupNodes.mockReset().mockResolvedValue([]);
});

test("sends the lock read from the server, unchanged", async () => {
  await expect(promotePolicy("alice", "acme", "web-app", "production", "b", "a")).resolves.toEqual({
    promoted: true,
  });
  expect(cincRequest).toHaveBeenCalledWith({
    user: "alice",
    org: "acme",
    method: "PUT",
    path: "/policy_groups/production/policies/web-app",
    body: lock("b"),
  });
});

test("writes nothing when the group no longer pins what the user saw", async () => {
  await expect(promotePolicy("alice", "acme", "web-app", "production", "b", "z")).resolves.toEqual({
    promoted: false,
    pin: "a",
  });
  expect(cincRequest).not.toHaveBeenCalled();
});

test("previews the change and the nodes it reaches", async () => {
  const node = { policyName: "web-app", policyGroup: "production", ohaiTime: NOW / 1000 };
  listPolicyGroupNodes.mockResolvedValue([
    { ...node, name: "a", revision: "a" },
    { ...node, name: "b", revision: "old" },
    { ...node, name: "c", policyName: "other", revision: "x" },
  ]);
  const res = await previewPromotion("alice", "acme", "web-app", "production", "b", NOW);
  expect(res.pin).toBe("a");
  expect(res.summary).toMatch(/1 cookbook version change/);
  expect(res.nodes).toEqual({ total: 2, behind: 1 });
  expect(cincRequest).not.toHaveBeenCalled();
});

test("previews what it can when a lock can't be read", async () => {
  getPolicyRevision.mockRejectedValue(new CincError(403, "no"));
  await expect(
    previewPromotion("alice", "acme", "web-app", "production", "b", NOW),
  ).resolves.toMatchObject({ pin: "a", summary: null });
});
