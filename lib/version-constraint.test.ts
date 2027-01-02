import { expect, test } from "vitest";
import { satisfies } from "./version-constraint";

test.each([
  ["8.6.2", "~> 8.6", true],
  ["9.0.0", "~> 8.6", false],
  ["8.6.9", "~> 8.6.2", true],
  ["8.7.0", "~> 8.6.2", false],
  ["1.9.9", "~> 1", true],
  ["2.0.0", "~> 1", false],
  ["0.1.0", "~> 0", true],
  ["1.10.0", "> 1.9.0", true],
  ["1.2.0", ">= 1.2", true],
  ["1.2.0", "< 1.2.0", false],
  ["1.2.0", "<= 1.2.0", true],
  ["1.2.0", "= 1.2.0", true],
  ["1.2.0", "1.2.0", true],
  ["1.2.0", "latest", false],
])("%s %s is %s", (version, constraint, expected) => {
  expect(satisfies(version, constraint)).toBe(expected);
});
