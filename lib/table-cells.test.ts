import { expect, test } from "vitest";
import { cellsFrom } from "./table-cells";

test("keeps a zero and blanks anything empty", () => {
  const values: Record<string, string | number | undefined> = { a: 0, b: "", c: "x" };
  expect(cellsFrom(["a", "b", "c", "d"], (n) => values[n])).toEqual({ a: 0, b: null, c: "x", d: null });
});
