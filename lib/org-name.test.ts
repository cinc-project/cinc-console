import { expect, test } from "vitest";
import { orgFullNameError, orgNameError, suggestOrgName } from "./org-name";

test.each([["payments"], ["a"], ["9-lives_x"], ["a".repeat(255)]])("accepts %s", (n) => {
  expect(orgNameError(n)).toBeNull();
});
test.each([[""], ["-a"], ["Payments"], ["a b"], ["a/b"], ["a\n"], ["a".repeat(256)]])(
  "rejects %j",
  (n) => expect(orgNameError(n)).not.toBeNull(),
);
test("display names are one line, counted in bytes", () => {
  expect(orgFullNameError("Zahlungen & Büro")).toBeNull();
  for (const bad of ["", "  ", " a", "a\nb", "é".repeat(512)]) expect(orgFullNameError(bad)).not.toBeNull();
});
test.each([
  ["Payments", "payments"],
  ["Payments & Billing", "payments-billing"],
  ["  Büro (EU)", "buro-eu"],
  ["日本", ""],
])("suggests a short name for %s", (full, short) => expect(suggestOrgName(full)).toBe(short));
