import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "@/test/axe";
import { RunListEditor } from "./run-list-editor";

function Harness({
  initial = [],
  choices = ["role[base]", "role[media-server]", "role[monitoring]", "recipe[apt]", "recipe[nginx]"],
  onChange = () => {},
}: {
  initial?: string[];
  choices?: string[];
  onChange?: (v: string[]) => void;
}) {
  const [entries, setEntries] = useState(initial);
  const [load] = useState(() => async () => choices.map((entry) => ({ entry, detail: "Role" })));
  return (
    <RunListEditor
      entries={entries}
      onChange={(v) => {
        setEntries(v);
        onChange(v);
      }}
      environment="_default"
      loadChoices={load}
    />
  );
}

const items = () =>
  within(screen.getByRole("list", { name: /Run list/ }))
    .getAllByRole("listitem")
    .map((li) => li.textContent);

describe("RunListEditor", () => {
  it("lists entries in order and reorders and removes them", async () => {
    render(<Harness initial={["role[base]", "recipe[apt]", "role[monitoring]"]} />);
    expect(items()[0]).toContain("base");
    expect(screen.getByRole("button", { name: "Move role[base] up" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move role[monitoring] down" })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: "Move role[base] down" }));
    expect(items()[0]).toContain("apt");
    expect(items()[1]).toContain("base");

    await userEvent.click(screen.getByRole("button", { name: "Remove recipe[apt]" }));
    expect(items()).toHaveLength(2);
  });

  it("suggests what the org has, skipping what's already there", async () => {
    render(<Harness initial={["role[base]"]} />);
    await userEvent.type(screen.getByLabelText("Add a recipe or role"), "m");
    const options = (await screen.findAllByRole("option")).map((o) => o.textContent);
    expect(options).toEqual(["role[media-server]Role", "role[monitoring]Role"]);

    await userEvent.click(screen.getByRole("option", { name: /media-server/ }));
    expect(items()[1]).toContain("media-server");
    expect(screen.getByLabelText("Add a recipe or role")).toHaveValue("");
  });

  it("adds a typed run-list entry, pins and namespaces included, with Enter", async () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await userEvent.type(screen.getByLabelText("Add a recipe or role"), "recipe[[apt::default@1.2.3]{Enter}");
    expect(onChange).toHaveBeenLastCalledWith(["recipe[apt::default@1.2.3]"]);
  });

  it("still takes typed entries when there are no suggestions", async () => {
    render(<Harness choices={[]} />);
    await userEvent.type(screen.getByLabelText("Add a recipe or role"), "role[[base]{Enter}");
    expect(items()[0]).toContain("base");
  });

  it("explains an entry it can't add", async () => {
    render(<Harness choices={[]} />);
    await userEvent.type(screen.getByLabelText("Add a recipe or role"), "nope{Enter}");
    expect(screen.getByRole("alert")).toHaveTextContent("role[NAME] or recipe[COOKBOOK]");
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
  });

  it("says what an empty run list means", () => {
    render(<Harness />);
    expect(screen.getByText(/runs nothing/)).toBeInTheDocument();
  });

  it("has no axe violations", async () => {
    const { container } = render(<Harness initial={["role[base]", "recipe[apt]"]} />);
    await userEvent.type(screen.getByLabelText("Add a recipe or role"), "m");
    expect(await axe(container)).toHaveNoViolations();
  });
});
