// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  buildQuery,
  filterError,
  parseSearch,
  queryOf,
  searchParamsOf,
  type NodeFilter,
} from "./node-query";

describe("buildQuery", () => {
  it("is every node without a filter", () => {
    expect(buildQuery(" ", [])).toBe("*:*");
  });

  it("matches part of a name or address", () => {
    expect(buildQuery("web-0", [])).toBe("(name:*web\\-0* OR ipaddress:*web\\-0*)");
  });

  it("joins fields with AND, and values of a single-valued field with OR", () => {
    const filters: NodeFilter[] = [
      { key: "environment", value: "prod" },
      { key: "environment", value: "qa" },
      { key: "tag", value: "a" },
      { key: "tag", value: "b" },
    ];
    expect(buildQuery("", filters)).toBe(
      "tags:a AND tags:b AND (chef_environment:prod OR chef_environment:qa)",
    );
  });

  it.each<[NodeFilter, string]>([
    [{ key: "platform", value: "Ubuntu 22.04" }, "(platform:ubuntu AND platform_version:22.04)"],
    [{ key: "cookbook", value: "nginx 12.4.1" }, "cookbooks_nginx_version:12.4.1"],
    [{ key: "cookbook", value: "nginx" }, "cookbooks_nginx_version:*"],
    [{ key: "client", value: "19.3.15" }, "chef_packages_chef_version:19.3.15"],
    [
      { key: "client", value: "19" },
      "(chef_packages_chef_version:19 OR chef_packages_chef_version:19.*)",
    ],
    [{ key: "attribute", value: "kernel.release=5.15*" }, "kernel_release:5.15*"],
    [{ key: "recipe", value: "nginx::ssl" }, "(recipe:nginx\\:\\:ssl OR recipes:nginx\\:\\:ssl)"],
  ])("writes %o", (filter, query) => {
    expect(buildQuery("", [filter])).toBe(query);
  });

  it("keeps a value from adding search syntax", () => {
    expect(buildQuery("", [{ key: "environment", value: "a OR name:*" }])).toBe(
      "chef_environment:a\\ OR\\ name\\:\\*",
    );
  });
});

describe("URL state", () => {
  it("round-trips filters", () => {
    const search = {
      text: "web",
      filters: [{ key: "attribute" as const, value: "a.b=c:d" }],
      query: null,
    };
    const q = new URLSearchParams(searchParamsOf(search));
    expect(parseSearch({ name: q.get("name")!, f: q.getAll("f") })).toEqual(search);
  });

  it("drops fields and values it doesn't know", () => {
    expect(
      parseSearch({ f: ["nope:x", "status:bogus", "environment:", "junk", "status:offline"] }).filters,
    ).toEqual([{ key: "status", value: "offline" }]);
  });

  it("a query replaces everything but status", () => {
    const s = parseSearch({ query: "platform:ubuntu", name: "x", f: ["tag:a", "status:ok"] });
    expect(s).toEqual({
      text: "",
      query: "platform:ubuntu",
      filters: [{ key: "status", value: "ok" }],
    });
    expect(queryOf({ ...s, query: " " })).toBe("*:*");
  });
});

it("explains a value it can't use", () => {
  expect(filterError("attribute", "kernel")).toMatch(/path=value/);
  expect(filterError("client", "latest")).toMatch(/version/);
  expect(filterError("tag", " ")).toMatch(/Enter/);
  expect(filterError("tag", "web")).toBeNull();
});
