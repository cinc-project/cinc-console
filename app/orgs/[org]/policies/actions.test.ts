// @vitest-environment node
import { expect, test, vi, beforeEach } from "vitest";
import { revalidatePath } from "next/cache";
import { CincError } from "@/lib/cinc/errors";

vi.mock("@/lib/session", () => ({ requireUser: async () => "alice" }));

const { deletePolicy, deletePolicyRevision } = vi.hoisted(() => ({
  deletePolicy: vi.fn(),
  deletePolicyRevision: vi.fn(),
}));
vi.mock("@/lib/cinc/policies", () => ({ deletePolicy, deletePolicyRevision }));

const { previewPromotion, promotePolicy } = vi.hoisted(() => ({
  previewPromotion: vi.fn(),
  promotePolicy: vi.fn(),
}));
vi.mock("@/lib/cinc/promote", () => ({ previewPromotion, promotePolicy }));

import {
  deletePolicyAction,
  deletePolicyRevisionAction,
  previewPromotionAction,
  promotePolicyAction,
} from "./actions";

beforeEach(() => {
  deletePolicy.mockReset();
  deletePolicyRevision.mockReset();
  previewPromotion.mockReset();
  promotePolicy.mockReset();
  vi.mocked(revalidatePath).mockClear();
});

test("deletes a single revision and revalidates", async () => {
  deletePolicyRevision.mockResolvedValueOnce(undefined);
  await expect(
    deletePolicyRevisionAction("acme", "web-app", "1.0.0"),
  ).resolves.toEqual({ ok: true });
  expect(deletePolicyRevision).toHaveBeenCalledWith("alice", "acme", "web-app", "1.0.0");
  expect(revalidatePath).toHaveBeenCalledWith("/orgs/acme/policies", "layout");
});

test("deletes the whole policy", async () => {
  deletePolicy.mockResolvedValueOnce(undefined);
  await expect(deletePolicyAction("acme", "web-app")).resolves.toEqual({ ok: true });
  expect(deletePolicy).toHaveBeenCalledWith("alice", "acme", "web-app");
});

test("maps 403 to forbidden and does not revalidate", async () => {
  deletePolicy.mockRejectedValueOnce(new CincError(403, "denied"));
  await expect(deletePolicyAction("acme", "web-app")).resolves.toEqual({
    error: "forbidden",
  });
  expect(revalidatePath).not.toHaveBeenCalled();
});

test("promotes and revalidates the whole org", async () => {
  promotePolicy.mockResolvedValueOnce({ promoted: true });
  await expect(promotePolicyAction("acme", "web-app", "production", "b", "a")).resolves.toEqual({
    ok: true,
  });
  expect(promotePolicy).toHaveBeenCalledWith("alice", "acme", "web-app", "production", "b", "a");
  expect(revalidatePath).toHaveBeenCalledWith("/orgs/acme", "layout");
});

test("reports the new pin when the group has moved", async () => {
  promotePolicy.mockResolvedValueOnce({ promoted: false, pin: "c" });
  await expect(promotePolicyAction("acme", "web-app", "production", "b", "a")).resolves.toEqual({
    conflict: { pin: "c" },
  });
});

test("refuses arguments that aren't strings", async () => {
  const bad = { toString: () => "production" } as unknown as string;
  await expect(promotePolicyAction("acme", "web-app", bad, "b", "a")).resolves.toEqual({
    error: "invalid name",
  });
  await expect(previewPromotionAction("acme", "web-app", bad, "b")).resolves.toEqual({
    error: "invalid name",
  });
  expect(promotePolicy).not.toHaveBeenCalled();
  expect(previewPromotion).not.toHaveBeenCalled();
});
