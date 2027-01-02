import { expect, test } from "vitest";
import { mergeEdit } from "./merge-edit";

test("puts only the user's changes on the current object", () => {
  const loaded = { name: "web", run_list: ["a"], normal: { tags: ["x"], app: { port: 80, host: "h" } } };
  const edited = { name: "web", run_list: ["a", "b"], normal: { tags: ["x"], app: { port: 81, host: "h" } } };
  const current = {
    name: "web",
    run_list: ["a"],
    normal: { tags: ["x", "y"], app: { port: 80, host: "new" } },
    automatic: { uptime: 1 },
  };
  expect(mergeEdit(loaded, edited, current)).toEqual({
    value: {
      name: "web",
      run_list: ["a", "b"],
      normal: { tags: ["x", "y"], app: { port: 81, host: "new" } },
      automatic: { uptime: 1 },
    },
  });
});

test("keeps additions and removals from both sides", () => {
  expect(mergeEdit({ a: 1, b: 1 }, { b: 1, c: 1 }, { a: 1, d: 1 })).toEqual({ value: { c: 1, d: 1 } });
  expect(mergeEdit({}, { n: { a: 1 } }, { n: { b: 1 } })).toEqual({ value: { n: { b: 1, a: 1 } } });
});

test("names the field both sides changed", () => {
  expect(mergeEdit({ n: { p: 1 } }, { n: { p: 2 } }, { n: { p: 3 } })).toEqual({ conflict: "n.p" });
  expect(mergeEdit({ l: ["a"] }, { l: ["a", "b"] }, { l: ["a", "c"] })).toEqual({ conflict: "l" });
  expect(mergeEdit({ p: 1 }, {}, { p: 2 })).toEqual({ conflict: "p" });
});

test("the same change on both sides isn't a conflict, whatever the key order", () => {
  expect(mergeEdit({ n: 1 }, { n: { a: 1, b: 2 } }, { n: { b: 2, a: 1 } })).toEqual({
    value: { n: { a: 1, b: 2 } },
  });
});

test("never mixes two encrypted values", () => {
  const enc = (encrypted_data: string, iv: string) => ({ encrypted_data, iv, cipher: "aes-256-gcm" });
  expect(mergeEdit({ p: enc("a", "1") }, { p: enc("b", "1") }, { p: enc("a", "2") })).toEqual({
    conflict: "p",
  });
});

test("a __proto__ key stays a plain key", () => {
  const edited = JSON.parse('{"__proto__":{"x":1}}');
  const res = mergeEdit({}, edited, {});
  expect(JSON.stringify(res)).toBe('{"value":{"__proto__":{"x":1}}}');
});
