import { expect, test } from "vitest";
import { permissionsHref } from "./acl-kinds";

test("permissionsHref builds the org and object permission pages", () => {
  expect(permissionsHref("acme", { kind: "organization" })).toBe("/orgs/acme/permissions/organization");
  expect(permissionsHref("acme", { kind: "nodes", name: "web01" })).toBe("/orgs/acme/permissions/nodes/web01");
});

test("permissionsHref encodes the org and name as single path segments", () => {
  expect(permissionsHref("a/b", { kind: "organization" })).toBe("/orgs/a%2Fb/permissions/organization");
  expect(permissionsHref("a/b", { kind: "nodes", name: "x/_acl" })).toBe(
    "/orgs/a%2Fb/permissions/nodes/x%2F_acl",
  );
});
