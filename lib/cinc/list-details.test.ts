// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";
import { CincError } from "./errors";

const { cincRequest } = vi.hoisted(() => ({ cincRequest: vi.fn() }));
vi.mock("./client", () => ({ cincRequest }));
import {
  MAX_COUNTED_BAGS,
  bagSizes,
  environmentSummaries,
  nodesByEnvironment,
  roleSummaries,
} from "./list-details";

beforeEach(() => {
  cincRequest.mockReset();
});
const found = (...data: object[]) => ({ total: data.length, rows: data.map((d) => ({ data: d })) });

test("summarizes every environment from one search", async () => {
  cincRequest.mockResolvedValueOnce(
    found(
      { name: "production", description: "Live", cookbook_versions: { nginx: "= 1.0.0", users: "= 2.0.0" } },
      { name: "qa", description: null, cookbook_versions: null },
    ),
  );
  expect([...(await environmentSummaries("anna", "acme"))!]).toEqual([
    ["production", { description: "Live", pins: 2 }],
    ["qa", { description: "", pins: 0 }],
  ]);
  expect(cincRequest).toHaveBeenCalledTimes(1);
});

test("counts a role's run list entries", async () => {
  cincRequest.mockResolvedValueOnce(found({ name: "web", description: "Web", run_list: ["role[base]", "recipe[nginx]"] }));
  expect((await roleSummaries("anna", "acme"))!.get("web")).toEqual({ description: "Web", entries: 2 });
});

test("counts nodes by environment, skipping any without one", async () => {
  cincRequest.mockResolvedValueOnce(found({ value: "qa" }, { value: "qa" }, { value: null }));
  expect([...(await nodesByEnvironment("anna", "acme"))!]).toEqual([["qa", 2]]);
});

test("is null, not zero, when the search fails", async () => {
  cincRequest.mockRejectedValue(new CincError(403, "no"));
  expect(await nodesByEnvironment("bob", "acme")).toBeNull();
  expect(await environmentSummaries("bob", "acme")).toBeNull();
});

test("counts a bag's items, and leaves one it can't read unknown", async () => {
  cincRequest.mockResolvedValueOnce({ a: "url", b: "url" }).mockRejectedValueOnce(new CincError(403, "no"));
  expect([...(await bagSizes("anna", "acme", ["secrets", "private"]))!]).toEqual([
    ["secrets", 2],
    ["private", null],
  ]);
});

test("doesn't send a request per bag for a long list", async () => {
  const many = Array.from({ length: MAX_COUNTED_BAGS + 1 }, (_, i) => `bag${i}`);
  expect(await bagSizes("anna", "acme", many)).toBeNull();
  expect(cincRequest).not.toHaveBeenCalled();
});
