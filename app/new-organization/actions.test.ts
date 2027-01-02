// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";
import { CincError } from "@/lib/cinc/errors";

vi.mock("@/lib/session", () => ({ requireUser: async () => "anna" }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const { createOrg, listUserOrgs } = vi.hoisted(() => ({ createOrg: vi.fn(), listUserOrgs: vi.fn() }));
vi.mock("@/lib/cinc/orgs", () => ({ createOrg, listUserOrgs }));
import { createOrganization } from "./actions";

beforeEach(() => [createOrg, listUserOrgs].forEach((f) => f.mockReset()));

test("creates it and says whether the creator is a member", async () => {
  createOrg.mockResolvedValue({ validator: "payments-validator", privateKey: "KEY" });
  listUserOrgs.mockResolvedValueOnce([{ name: "payments" }]);
  expect(await createOrganization("payments", "Payments")).toEqual({
    name: "payments",
    validator: "payments-validator",
    privateKey: "KEY",
    member: true,
  });
  expect(createOrg).toHaveBeenCalledWith("anna", "payments", "Payments");
  // The key must come back even when the check after it fails.
  listUserOrgs.mockRejectedValueOnce(new CincError(500, "x"));
  expect(await createOrganization("payments", "Payments")).toMatchObject({ privateKey: "KEY", member: null });
});

test.each([["../x", "X"], ["ok", ""], [{}, "X"], ["ok", 1]])("refuses %j, %j", async (name, full) => {
  expect(await createOrganization(name as string, full as string)).toHaveProperty("error");
  expect(createOrg).not.toHaveBeenCalled();
});

test.each([[403, "forbidden"], [409, "conflict"], [500, "server error (500)"]])(
  "maps %i",
  async (status, error) => {
    createOrg.mockRejectedValueOnce(new CincError(status, "x"));
    expect(await createOrganization("payments", "Payments")).toEqual({ error });
  },
);
