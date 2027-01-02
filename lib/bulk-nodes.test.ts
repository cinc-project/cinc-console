import { expect, test } from "vitest";
import { describeOutcome, tagError } from "./bulk-nodes";

test("groups failures by reason and offers them again", () => {
  const out = describeOutcome({ kind: "delete", alsoClients: true }, [
    { name: "a", done: true },
    { name: "b", clientKept: "forbidden" },
    { name: "c", error: "forbidden" },
    { name: "d", error: "forbidden" },
    { name: "e", error: "server error (500)" },
  ]);
  expect(out.title).toBe("Deleted 2 of 5 nodes");
  expect(out.problems.map((p) => p.text)).toEqual([
    "c and d weren't deleted: you don't have permission.",
    "e wasn't deleted: server error (500).",
    "The client of b wasn't deleted: you don't have permission to delete it. Its key keeps working.",
  ]);
  expect(out.failed).toEqual(["b", "c", "d", "e"]);
});

test("counts nodes that already were as asked, and explains skipped ones", () => {
  const out = describeOutcome({ kind: "move", environment: "staging" }, [
    { name: "a", done: true },
    { name: "b", unchanged: true },
    { name: "c", skipped: "policy" },
  ]);
  expect(out.title).toBe("Moved 1 of 2 nodes to staging; 1 was already there");
  expect(out.problems[0].text).toBe("c was skipped: it uses a policy, so an environment has no effect.");
  expect(out.failed).toEqual([]);
});

test("says so when nothing had to change", () => {
  expect(describeOutcome({ kind: "add-tag", tag: "x" }, [{ name: "a", unchanged: true }]).title).toBe(
    "Nothing to change; 1 already had it",
  );
});

test("says which tag was removed", () => {
  const results = [{ name: "a", done: true as const }, { name: "b", unchanged: true as const }];
  expect(describeOutcome({ kind: "remove-tag", tag: "x" }, results).title).toBe(
    "Removed x from 1 node; 1 didn't have it",
  );
});

test("tags are short and printable", () => {
  expect(tagError("canary")).toBeNull();
  for (const bad of ["", " ", "a\u0000b", "x".repeat(201)]) expect(tagError(bad)).not.toBeNull();
});
