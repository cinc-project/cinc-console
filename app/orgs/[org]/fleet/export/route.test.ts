// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";

const { requireUser, searchNodes, Unauthorized } = vi.hoisted(() => ({
  requireUser: vi.fn(),
  searchNodes: vi.fn(),
  Unauthorized: class extends Error {},
}));
vi.mock("@/lib/session", () => ({ requireUser, Unauthorized }));
vi.mock("@/lib/cinc/search-nodes", () => ({ searchNodes, nodesCsv: () => "name\r\n" }));

import { GET } from "./route";

const get = (query = "") =>
  GET(new Request(`http://c/orgs/acme/fleet/export${query}`), {
    params: Promise.resolve({ org: "acme" }),
  });
beforeEach(() => {
  requireUser.mockReset().mockResolvedValue("alice");
  searchNodes.mockReset().mockResolvedValue({ nodes: [], total: 0 });
});

test("downloads the same search the page shows", async () => {
  const res = await get("?f=environment:qa&f=tag:web");
  expect(res.headers.get("content-type")).toMatch("text/csv");
  expect(res.headers.get("content-disposition")).toMatch("attachment");
  expect(searchNodes.mock.calls[0].slice(0, 3)).toEqual([
    "alice",
    "acme",
    {
      text: "",
      query: null,
      filters: [
        { key: "environment", value: "qa" },
        { key: "tag", value: "web" },
      ],
    },
  ]);
});

test("answers errors with a status, not a file", async () => {
  requireUser.mockRejectedValueOnce(new Unauthorized());
  expect((await get()).status).toBe(401);
  searchNodes.mockResolvedValueOnce({ invalid: true });
  expect((await get("?query=(")).status).toBe(400);
  searchNodes.mockResolvedValueOnce({ error: "forbidden" });
  expect((await get()).status).toBe(403);
});
