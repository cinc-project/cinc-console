import { useState } from "react";
import { expect, test, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RunListField } from "./run-list-field";

const onChange = vi.fn();
beforeEach(() => onChange.mockClear());

const loadChoices = async () => [];

const items = ["recipe[a]", "recipe[b]"];

test("appends a typed entry via onChange", async () => {
  render(<RunListField items={items} onChange={onChange} loadChoices={loadChoices} />);
  await userEvent.click(screen.getByLabelText("Add a recipe or role"));
  await userEvent.paste("role[web]"); // paste: type() treats "[" as special
  await userEvent.keyboard("{Enter}");
  expect(onChange).toHaveBeenCalledWith(["recipe[a]", "recipe[b]", "role[web]"]);
});

test("removes an entry via onChange", async () => {
  render(<RunListField items={items} onChange={onChange} loadChoices={loadChoices} />);
  await userEvent.click(screen.getByRole("button", { name: "Remove recipe[a]" }));
  expect(onChange).toHaveBeenCalledWith(["recipe[b]"]);
});

test("reorders entries via onChange", async () => {
  render(<RunListField items={items} onChange={onChange} loadChoices={loadChoices} />);
  await userEvent.click(screen.getByRole("button", { name: "Move recipe[b] up" }));
  expect(onChange).toHaveBeenCalledWith(["recipe[b]", "recipe[a]"]);
});

test("shows an empty state with no items", () => {
  render(<RunListField items={[]} onChange={onChange} loadChoices={loadChoices} />);
  expect(screen.getByText(/empty run list/i)).toBeInTheDocument();
});

function Stateful({ initial }: { initial: string[] }) {
  const [list, setList] = useState(initial);
  return <RunListField items={list} onChange={setList} loadChoices={loadChoices} />;
}

test("focus follows an entry as it moves", async () => {
  render(<Stateful initial={["recipe[a]", "recipe[b]", "recipe[c]"]} />);
  await userEvent.click(screen.getByRole("button", { name: "Move recipe[c] up" }));
  expect(screen.getByRole("button", { name: "Move recipe[c] up" })).toHaveFocus();
  // At the top "up" is disabled, so focus goes to the way back.
  await userEvent.keyboard("{Enter}");
  expect(screen.getByRole("button", { name: "Move recipe[c] down" })).toHaveFocus();
});

test("removing an entry moves focus to the new entry field", async () => {
  render(<Stateful initial={["recipe[a]"]} />);
  await userEvent.click(screen.getByRole("button", { name: "Remove recipe[a]" }));
  expect(screen.getByLabelText("Add a recipe or role")).toHaveFocus();
});
