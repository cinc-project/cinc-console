import { expect, test } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "@/test/axe";
import { ClientsTable } from "./clients-table";

const NOW = 1_800_000_000_000;
const renderIt = () =>
  render(
    <ClientsTable
      basePath="/orgs/acme/clients"
      since={Date.UTC(2026, 11, 24)}
      now={NOW}
      clients={[
        { name: "silent", lastContact: null, signsWith: null },
        { name: "modern", lastContact: NOW - 60_000, signsWith: "SHA-256" },
        { name: "legacy", lastContact: NOW - 180_000, signsWith: "SHA-1" },
      ]}
    />,
  );
const names = () =>
  within(screen.getByRole("table"))
    .getAllByRole("link")
    .map((a) => a.textContent);

test("puts SHA-1 clients first and sums up", () => {
  renderIt();
  expect(names()).toEqual(["legacy", "modern", "silent"]);
  expect(
    screen.getByText(
      "1 of 3 clients still signs with SHA-1. 1 hasn’t been heard from since the server started on Dec 24.",
    ),
  ).toBeInTheDocument();
});

test("narrows to SHA-1 clients", async () => {
  renderIt();
  const toggle = screen.getByRole("button", { name: "Show SHA-1 only" });
  await userEvent.click(toggle);
  expect(toggle).toHaveAttribute("aria-pressed", "true");
  expect(names()).toEqual(["legacy"]);
});

test("filters by name", async () => {
  renderIt();
  await userEvent.type(screen.getByLabelText("Filter clients"), "MOD");
  expect(names()).toEqual(["modern"]);
  expect(screen.getByText("1–1 of 1 (3 total)")).toBeInTheDocument();
});

test("has no axe violations", async () => {
  const { container } = renderIt();
  expect(await axe(container)).toHaveNoViolations();
});
