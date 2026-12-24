import { expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "@/test/axe";
import { OrgSwitcher } from "./org-switcher";

vi.mock("next/navigation", () => ({ useParams: () => ({ org: "acme" }) }));

const orgs = [
  { name: "acme", full_name: "Acme Corp" },
  { name: "beta", full_name: "Beta" },
];
const trigger = () => screen.getByRole("button", { name: "Organization: Acme Corp" });

test("discloses a link to each organization and marks the current one", async () => {
  const { container } = render(<OrgSwitcher orgs={orgs} />);
  expect(trigger()).toHaveAttribute("aria-expanded", "false");
  await userEvent.click(trigger());
  expect(trigger()).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByRole("link", { name: "Acme Corp" })).toHaveAttribute("aria-current", "true");
  expect(screen.getByRole("link", { name: "Beta" })).toHaveAttribute("href", "/orgs/beta");
  expect(await axe(container)).toHaveNoViolations();
});

test("works by keyboard: Tab enters the list, Escape closes it and restores focus", async () => {
  render(<OrgSwitcher orgs={orgs} />);
  await userEvent.tab();
  await userEvent.keyboard("{Enter}");
  await userEvent.tab();
  expect(screen.getByRole("link", { name: "Acme Corp" })).toHaveFocus();
  await userEvent.keyboard("{Escape}");
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
  expect(trigger()).toHaveFocus();
});

test("closes when focus leaves it or on a click outside", async () => {
  render(
    <>
      <OrgSwitcher orgs={orgs} />
      <button>after</button>
    </>,
  );
  await userEvent.click(trigger());
  await userEvent.tab();
  await userEvent.tab();
  await userEvent.tab();
  expect(screen.getByRole("button", { name: "after" })).toHaveFocus();
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
  await userEvent.click(trigger());
  await userEvent.click(document.body);
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
});
