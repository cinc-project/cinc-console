import { createRef } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "@/test/axe";
import { RunListPicker } from "./run-list-picker";

const onAdd = vi.fn();
const loadChoices = vi.fn(async (environment: string) =>
  environment === "mail"
    ? [{ entry: "recipe[postfix]", detail: "Recipe · postfix 6.0.1" }]
    : [
        { entry: "role[nginx]", detail: "Role · Reverse proxy" },
        { entry: "recipe[nginx]", detail: "Recipe · nginx 12.4.1" },
        { entry: "recipe[nginx::ssl]", detail: "Recipe · nginx 12.4.1" },
      ],
);
beforeEach(() => {
  onAdd.mockClear();
  loadChoices.mockClear();
});

const picker = (props: Partial<Parameters<typeof RunListPicker>[0]> = {}) => (
  <RunListPicker
    inputRef={createRef()}
    exclude={[]}
    loadChoices={loadChoices}
    onAdd={onAdd}
    {...props}
  />
);
const box = () => screen.getByRole("combobox", { name: "Add a recipe or role" });

test("moves through the choices with the arrows and adds with Enter", async () => {
  render(picker());
  await userEvent.type(box(), "ngi");
  const options = await screen.findAllByRole("option");
  expect(options).toHaveLength(4); // three matches, and what was typed
  expect(box()).toHaveAttribute("aria-activedescendant", options[0].id);
  await userEvent.keyboard("{ArrowDown}{Enter}");
  expect(onAdd).toHaveBeenCalledWith("recipe[nginx]");
  expect(box()).toHaveValue("");
  expect(box()).toHaveFocus();
});

test("offers exactly what was typed, marked as not checked", async () => {
  render(picker());
  await userEvent.type(box(), "recipe[[mine]");
  await userEvent.click(await screen.findByRole("option", { name: /recipe\[mine\].*not checked/ }));
  expect(onAdd).toHaveBeenCalledWith("recipe[mine]");
});

test("leaves out what's already in the list, and says so on Enter", async () => {
  render(picker({ exclude: ["recipe[nginx]"] }));
  await userEvent.type(box(), "recipe[[nginx]{Escape}{Enter}");
  expect(onAdd).not.toHaveBeenCalled();
  expect(screen.getByRole("alert")).toHaveTextContent("already in the run list");
});

test("Escape closes the list and nothing around it", async () => {
  const outer = vi.fn();
  render(<div onKeyDown={outer}>{picker()}</div>);
  await userEvent.type(box(), "n");
  await screen.findAllByRole("option");
  outer.mockClear();
  await userEvent.keyboard("{Escape}");
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  expect(outer).not.toHaveBeenCalled();
});

test("loads the choices of the environment it's given", async () => {
  const { rerender } = render(picker({ environment: "qa" }));
  rerender(picker({ environment: "mail" }));
  await userEvent.type(box(), "post");
  expect(await screen.findByRole("option", { name: /postfix 6.0.1/ })).toBeInTheDocument();
  expect(loadChoices.mock.calls.map(([e]) => e)).toEqual(["qa", "mail"]);
});

test("has no axe violations while open", async () => {
  const { container } = render(picker());
  await userEvent.type(box(), "ngi");
  await screen.findAllByRole("option");
  expect(await axe(container)).toHaveNoViolations();
});
