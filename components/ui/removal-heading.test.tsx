import { expect, test } from "vitest";
import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RemovalHeading } from "./removal-heading";

function List() {
  const [rows, setRows] = useState(["a", "b"]);
  return (
    <>
      <RemovalHeading count={rows.length}>Users</RemovalHeading>
      {rows.map((r) => (
        <button key={r} onClick={() => setRows(rows.filter((x) => x !== r))}>
          Remove {r}
        </button>
      ))}
      <button onClick={() => setRows(rows.slice(1))}>Remove first</button>
      <button onClick={() => setRows([...rows, "c"])}>Add</button>
    </>
  );
}

test("takes focus when the focused row is removed", async () => {
  render(<List />);
  await userEvent.click(screen.getByRole("button", { name: "Remove a" }));
  expect(screen.getByRole("heading", { name: "Users" })).toHaveFocus();
});

test("leaves focus alone when it isn't lost, or when a row is added", async () => {
  render(<List />);
  const first = screen.getByRole("button", { name: "Remove first" });
  await userEvent.click(first);
  expect(first).toHaveFocus();
  const add = screen.getByRole("button", { name: "Add" });
  await userEvent.click(add);
  expect(add).toHaveFocus();
});
