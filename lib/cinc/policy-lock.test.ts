import { describe, expect, it } from "vitest";
import {
  compareLocks,
  describeSource,
  diffRunList,
  parsePolicyLock,
  summarizeComparison,
} from "./policy-lock";

const LOCK = {
  revision_id: "r1",
  run_list: ["recipe[users::default]", "recipe[web-app::default]"],
  named_run_lists: { rollback: ["recipe[web-app::rollback]"] },
  cookbook_locks: {
    "web-app": { version: "3.1.4", identifier: "aaa", scm_info: { revision: "7be41d9ffff" } },
    openssl: { version: "8.7.0", identifier: "bbb" },
    users: { version: "2.1.0", identifier: "ccc" },
  },
  default_attributes: { nginx: { workers: 2, ports: [80, 443] }, empty: {} },
  override_attributes: { nginx: { workers: 4 } },
};

describe("parsePolicyLock", () => {
  it("reads run lists, cookbooks and attributes", () => {
    const lock = parsePolicyLock(LOCK);
    expect(lock.runList).toEqual(LOCK.run_list);
    expect(lock.namedRunLists).toEqual([
      { name: "rollback", items: ["recipe[web-app::rollback]"] },
    ]);
    expect(lock.cookbooks.map((c) => c.name)).toEqual(["web-app", "openssl", "users"]);
    expect(lock.attributes).toEqual([
      { path: "nginx.workers", level: "default", value: 2 },
      { path: "nginx.ports", level: "default", value: [80, 443] },
      { path: "empty", level: "default", value: {} },
      { path: "nginx.workers", level: "override", value: 4 },
    ]);
  });

  it.each([null, "text", [], {}, { cookbook_locks: null, run_list: "x", default_attributes: 1 }])(
    "reads %j as an empty lock",
    (data) => {
      expect(parsePolicyLock(data)).toEqual({
        runList: [],
        namedRunLists: [],
        cookbooks: [],
        attributes: [],
      });
    },
  );

  it("quotes a key with a dot, so it can't pass for two levels", () => {
    expect(
      parsePolicyLock({ default_attributes: { "a.b": 1, a: { b: 2 } } }).attributes.map((a) => a.path),
    ).toEqual(expect.arrayContaining(['"a.b"', "a.b"]));
  });
});

describe("describeSource", () => {
  it.each([
    [{ source_options: { git: "https://x/y.git", revision: "1c08fa2999" } }, "git 1c08fa2"],
    [{ source_options: { artifactserver: "https://supermarket.chef.io/api" } }, "Supermarket"],
    [{ source_options: { artifactserver: "https://books.example/api" } }, "books.example"],
    [{ scm_info: { revision: "7be41d9ffff" } }, "git 7be41d9"],
    [
      { scm_info: { revision: "7be41d9ffff", working_tree_clean: false } },
      "git 7be41d9, with uncommitted changes",
    ],
    [{ source: "cookbooks/web" }, "Local path"],
    [{}, "Not recorded"],
  ])("%j is %s", (lock, want) => expect(describeSource(lock)).toBe(want));
});

describe("compareLocks", () => {
  const from = parsePolicyLock(LOCK);

  it("finds no difference between a lock and itself", () => {
    const same = compareLocks(from, from);
    expect(same.identical).toBe(true);
    expect(same.unchangedCookbooks).toBe(3);
    expect(summarizeComparison(same)).toMatch(/^No differences/);
  });

  it("classifies every kind of cookbook change", () => {
    const to = parsePolicyLock({
      ...LOCK,
      cookbook_locks: {
        "web-app": { version: "3.2.0", identifier: "a2" },
        openssl: { version: "8.6.2", identifier: "b2" },
        users: { version: "2.1.0", identifier: "c2" },
        logrotate: { version: "3.0.9", identifier: "d" },
      },
    });
    const kinds = (a: typeof from, b: typeof from) =>
      Object.fromEntries(compareLocks(a, b).cookbooks.map((c) => [c.name, c.kind]));
    expect(kinds(from, to)).toEqual({
      logrotate: "added",
      openssl: "downgraded",
      users: "content",
      "web-app": "upgraded",
    });
    expect(kinds(to, from).logrotate).toBe("removed");
    expect(summarizeComparison(compareLocks(from, to))).toBe(
      "2 cookbook version changes, 1 cookbook added and 1 cookbook with the same version but different content.",
    );
  });

  it("compares versions by number, not by text", () => {
    const at = (version: string) => parsePolicyLock({ cookbook_locks: { a: { version } } });
    expect(compareLocks(at("1.9.0"), at("1.10.0")).cookbooks[0].kind).toBe("upgraded");
  });

  it("reports only run lists that differ, including named ones", () => {
    const to = parsePolicyLock({ ...LOCK, named_run_lists: { rollback: [], hotfix: ["recipe[a]"] } });
    expect(compareLocks(from, to).runLists).toEqual([
      { name: "rollback", lines: [{ item: "recipe[web-app::rollback]", change: "removed" }] },
      { name: "hotfix", lines: [{ item: "recipe[a]", change: "added" }] },
    ]);
  });

  it("compares attributes per level and ignores key order", () => {
    const attrs = (d: unknown, o: unknown = {}) =>
      parsePolicyLock({ default_attributes: d, override_attributes: o });
    expect(compareLocks(attrs({ a: [{ x: 1, y: 2 }] }), attrs({ a: [{ y: 2, x: 1 }] })).identical).toBe(
      true,
    );
    expect(compareLocks(attrs({ a: 1, b: 2 }), attrs({ a: 2 }, { b: 2 })).attributes).toEqual([
      { path: "a", level: "default", kind: "changed", from: 1, to: 2 },
      { path: "b", level: "default", kind: "removed", from: 2, to: undefined },
      { path: "b", level: "override", kind: "added", from: undefined, to: 2 },
    ]);
  });
});

describe("diffRunList", () => {
  const show = (from: string[], to: string[]) =>
    diffRunList(from, to).map((l) => ({ same: " ", added: "+", removed: "-" })[l.change] + l.item);

  it("keeps order, and shows a move as removed and added", () => {
    expect(show(["a", "b", "c"], ["a", "x", "c"])).toEqual([" a", "-b", "+x", " c"]);
    expect(show(["a", "b"], ["b", "a"])).toEqual(["-a", " b", "+a"]);
    expect(show([], ["a"])).toEqual(["+a"]);
    expect(show([], [])).toEqual([]);
  });
});
