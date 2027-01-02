// @vitest-environment node
import { expect, test, vi, beforeEach } from "vitest";
import { CincError } from "@/lib/cinc/errors";

vi.mock("@/lib/session", () => ({ requireUser: async () => "alice" }));

const { get, update, create, remove } = vi.hoisted(() => ({
  get: vi.fn(),
  update: vi.fn(),
  create: vi.fn(),
  remove: vi.fn(),
}));
vi.mock("@/lib/cinc/resource", () => ({
  makeResource: () => ({ get, update, create, remove }),
}));

import { saveRole, createRole, deleteRole } from "./actions";

beforeEach(() => {
  get.mockReset();
  get.mockResolvedValue({ name: "web01" });
  update.mockReset();
  create.mockReset();
  remove.mockReset();
});

test("saveRole translates 403 into a forbidden result", async () => {
  update.mockRejectedValueOnce(new CincError(403, "denied"));
  await expect(saveRole("acme", "web01", '{"name":"web01","description":"new"}', '{"name":"web01"}')).resolves.toEqual({
    error: "forbidden",
  });
});

test("saveRole rejects invalid JSON without calling the server", async () => {
  await expect(saveRole("acme", "web01", "{not json", "{}")).resolves.toEqual({
    error: "invalid JSON",
  });
  expect(update).not.toHaveBeenCalled();
});

test("saveRole saves valid JSON", async () => {
  update.mockResolvedValueOnce({});
  await expect(saveRole("acme", "web01", '{"name":"web01","description":"new"}', '{"name":"web01"}')).resolves.toEqual({
    ok: true,
  });
  expect(update).toHaveBeenCalledWith("alice", "acme", "web01", {
    name: "web01",
    description: "new",
  });
});

test("saveRole keeps what changed on the server since the page loaded", async () => {
  get.mockResolvedValueOnce({ name: "web01", other: "theirs" });
  update.mockResolvedValueOnce({});
  await saveRole("acme", "web01", '{"name":"web01","description":"new"}', '{"name":"web01"}');
  expect(update).toHaveBeenCalledWith("alice", "acme", "web01", {
    name: "web01",
    description: "new",
    other: "theirs",
  });
});

test("createRole injects the name", async () => {
  create.mockResolvedValueOnce({});
  await createRole("acme", "web02", '{"run_list":[]}');
  expect(create).toHaveBeenCalledWith("alice", "acme", {
    run_list: [],
    name: "web02",
  });
});

test("deleteRole removes by name", async () => {
  remove.mockResolvedValueOnce({});
  await expect(deleteRole("acme", "web01")).resolves.toEqual({ ok: true });
  expect(remove).toHaveBeenCalledWith("alice", "acme", "web01");
});
