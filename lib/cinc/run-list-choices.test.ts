// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";
import { CincError } from "./errors";

const { cincRequest, partialSearch } = vi.hoisted(() => ({
  cincRequest: vi.fn(),
  partialSearch: vi.fn(),
}));
vi.mock("./client", () => ({ cincRequest }));
vi.mock("./search", () => ({ partialSearch }));

import { runListChoices } from "./run-list-choices";

beforeEach(() => {
  partialSearch.mockReset().mockResolvedValue([{ name: "web", description: "Reverse proxy" }]);
  cincRequest.mockReset().mockImplementation(async ({ path }: { path: string }) => {
    if (path === "/roles") return { web: "url", base: "url" };
    if (path === "/environments/prod/recipes") return ["nginx", "nginx::ssl"];
    if (path === "/environments/prod/cookbooks")
      return { nginx: { versions: [{ version: "9.0.0" }, { version: "12.4.1" }] } };
    throw new CincError(404, "no");
  });
});

test("lists roles, then the environment's recipes with their version", async () => {
  await expect(runListChoices("alice", "acme", "prod")).resolves.toEqual([
    { entry: "role[base]", detail: "Role" },
    { entry: "role[web]", detail: "Role · Reverse proxy" },
    { entry: "recipe[nginx]", detail: "Recipe · nginx 12.4.1" },
    { entry: "recipe[nginx::ssl]", detail: "Recipe · nginx 12.4.1" },
  ]);
});

test("keeps the half it can read", async () => {
  partialSearch.mockRejectedValue(new CincError(403, "no"));
  await expect(runListChoices("alice", "acme", "gone")).resolves.toEqual([
    { entry: "role[base]", detail: "Role" },
    { entry: "role[web]", detail: "Role" },
  ]);
});
