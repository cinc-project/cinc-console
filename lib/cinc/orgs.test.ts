// @vitest-environment node
import { expect, test, vi } from "vitest";

const req = vi.fn();
vi.mock("./client", () => ({ cincRequest: (...a: unknown[]) => req(...a) }));

import { CincError } from "./errors";
import { canCreateOrgs, createOrg, listUserOrgs } from "./orgs";
import { cincPath } from "./path";

test("maps organization sub-objects", async () => {
  req.mockResolvedValueOnce([
    { organization: { name: "acme", full_name: "Acme Inc" } },
    { organization: { name: "beta" } },
  ]);
  await expect(listUserOrgs("alice")).resolves.toEqual([
    { name: "acme", full_name: "Acme Inc" },
    { name: "beta", full_name: undefined },
  ]);
  expect(req).toHaveBeenCalledWith({
    user: "alice",
    method: "GET",
    path: cincPath`/users/alice/organizations`,
  });
});

test("remembers for a while who may create organizations", async () => {
  req.mockReset();
  req.mockResolvedValueOnce({});
  expect(await canCreateOrgs("sam")).toBe(true);
  expect(await canCreateOrgs("sam")).toBe(true);
  req.mockRejectedValueOnce(new CincError(403, "no"));
  expect(await canCreateOrgs("bob")).toBe(false);
  expect(await canCreateOrgs("bob")).toBe(false);
  expect(req).toHaveBeenCalledTimes(2);
  // A failure isn't an answer, so the next page asks again.
  req.mockRejectedValueOnce(new CincError(500, "x")).mockResolvedValueOnce({});
  expect(await canCreateOrgs("ann")).toBe(false);
  expect(await canCreateOrgs("ann")).toBe(true);
});

test("creates an organization and returns its validator's key", async () => {
  req.mockResolvedValueOnce({ clientname: "pay-validator", private_key: "PEM" });
  expect(await createOrg("sam", "pay", "Payments")).toEqual({
    validator: "pay-validator",
    privateKey: "PEM",
  });
  expect(req).toHaveBeenLastCalledWith({
    user: "sam",
    method: "POST",
    path: cincPath`/organizations`,
    body: { name: "pay", full_name: "Payments" },
  });
});
