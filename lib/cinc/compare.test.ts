// @vitest-environment node
import { expect, test } from "vitest";
import { compareEnvironments } from "./compare-environments";
import { compareNodes } from "./compare-nodes";

test("compares what two environments give their nodes", () => {
  const res = compareEnvironments(
    {
      name: "staging",
      data: {
        cookbook_versions: { nginx: "= 12.4.1", users: "= 2.1.0", openssl: "~> 8.6", gone: "= 9.0.0" },
        default_attributes: { nginx: { workers: 2 } },
      },
      versions: new Map([["nginx", "12.4.1"], ["users", "2.1.0"], ["openssl", "8.6.2"], ["logs", "1.0.0"], ["apt", "1.0.0"]]),
    },
    {
      name: "production",
      data: {
        cookbook_versions: { nginx: "= 12.3.2", openssl: "~>8.6" },
        default_attributes: { nginx: { workers: 1 } },
      },
      versions: new Map([["nginx", "12.3.2"], ["users", "2.1.0"], ["openssl", "8.6.2"], ["logs", "1.0.0"]]),
    },
  );
  expect(res.cookbooks.map((c) => [c.name, c.difference])).toEqual([
    ["apt", "missing-to"],
    ["nginx", "older"],
    ["users", "unpinned-to"],
    ["logs", "unpinned-both"],
    ["openssl", "same"],
  ]);
  expect(res.unpinned).toEqual(["users", "logs"]);
  expect(res.attributes).toMatchObject([{ path: "nginx.workers", from: 2, to: 1 }]);
});

test("compares two nodes, leaving out what they report about themselves", () => {
  const base = { chef_environment: "production", normal: { tags: ["db"] } };
  const res = compareNodes(
    {
      ...base,
      name: "a",
      run_list: ["role[base]"],
      default: { pg: { max: 100 } },
      automatic: { ipaddress: "10.0.0.1", kernel: { release: "6.8" }, cookbooks: { pg: { version: "2.0.0" }, x: { version: "1.0.0" } } },
    },
    {
      ...base,
      name: "b",
      run_list: ["role[base]", "recipe[pg]"],
      default: { pg: { max: 100 } },
      override: { pg: { max: 200 } },
      automatic: { ipaddress: "10.0.0.2", kernel: { release: "6.9" }, cookbooks: { pg: { version: "1.9.0" }, x: { version: "1.0.0" } } },
    },
  );
  expect(res.basics.find((b) => b.label === "Kernel")).toMatchObject({ from: "6.8", to: "6.9" });
  expect(res.tags.same).toBe(true);
  expect(res.runList.at(-1)).toEqual({ item: "recipe[pg]", change: "added" });
  expect(res.cookbooks).toEqual([
    { name: "pg", from: "2.0.0", to: "1.9.0", older: "to" },
    { name: "x", from: "1.0.0", to: "1.0.0", older: null },
  ]);
  expect(res.attributes).toMatchObject([{ path: "pg.max", from: 100, to: 200, kind: "changed" }]);
  expect(res.sameAttributes).toEqual([]);
});
