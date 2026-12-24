import { expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import { JsonDiffView } from "./json-diff-view";

test("says in words what each line does, not only by sign and color", () => {
  render(
    <JsonDiffView
      lines={[
        { kind: "added", path: "a", after: 1 },
        { kind: "removed", path: "b", before: 2 },
        { kind: "changed", path: "c", before: 3, after: 4 },
      ]}
    />,
  );
  const spoken = screen.getAllByRole("listitem").map((li) => {
    const copy = li.cloneNode(true) as HTMLElement;
    copy.querySelectorAll('[aria-hidden="true"]').forEach((e) => e.remove());
    return copy.textContent?.replace(/\s+/g, " ").trim();
  });
  expect(spoken).toEqual(["Added a: 1", "Removed b: 2", "Changed c: 3 to 4"]);
});
