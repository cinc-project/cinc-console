// @vitest-environment node
import { expect, test } from "vitest";
import { resolveSides } from "./compare-sides";

const pins = [
  { name: "production", revision: "a" },
  { name: "staging", revision: "b" },
  { name: "empty", revision: null },
];
const revisions = ["a", "b", "c"];

test("reads groups and revisions", () => {
  expect(resolveSides({ from: "group:production", to: "revision:c" }, pins, revisions)).toEqual({
    from: { value: "group:production", group: "production", revision: "a" },
    to: { value: "revision:c", group: null, revision: "c" },
  });
});

test("fills in a missing or unknown side with something different", () => {
  const res = resolveSides({ to: "revision:a", from: "group:gone" }, pins, revisions);
  expect(res?.to.revision).toBe("a");
  expect(res?.from.revision).toBe("b");
});

test("a group that pins nothing can't be a side", () => {
  expect(resolveSides({ from: "group:empty" }, pins, revisions)?.from.group).toBe("production");
});

test("has nothing to compare without revisions", () => {
  expect(resolveSides({}, [], [])).toBeNull();
});
