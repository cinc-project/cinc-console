import { expect, test, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "@/test/axe";
import { PolicyRevisions } from "./policy-revisions";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

const ok = async () => ({ ok: true as const });

const renderRevisions = () =>
  render(
    <PolicyRevisions
      org="acme"
      name="web-app"
      revisions={[
        { revision: "1.0.0", groups: ["production"], nodes: 42 },
        { revision: "2.0.0", groups: ["qa", "staging"], nodes: null },
      ]}
      groups={[{ name: "production", revision: "1.0.0" }]}
      promote={{ onPreview: vi.fn(), onPromote: vi.fn() }}
      onDeleteRevision={ok}
    />,
  );

const row = (revision: string) =>
  screen.getByRole("rowheader", { name: revision }).closest("tr") as HTMLElement;

test("shows where each revision is pinned and how many nodes ran it", () => {
  renderRevisions();
  const older = within(row("1.0.0"));
  expect(older.getByRole("link", { name: "production" })).toHaveAttribute(
    "href",
    "/orgs/acme/policy_groups/production",
  );
  expect(older.getByText("42")).toBeInTheDocument();
  const newer = within(row("2.0.0"));
  expect(newer.getByRole("link", { name: "qa" })).toBeInTheDocument();
  expect(newer.getByRole("link", { name: "staging" })).toBeInTheDocument();
  expect(newer.getByText("—")).toBeInTheDocument();
});

test("warns that deleting a pinned revision affects its groups", async () => {
  renderRevisions();
  await userEvent.click(within(row("1.0.0")).getByRole("button", { name: "More actions for revision 1.0.0" }));
  await userEvent.click(screen.getByRole("button", { name: "Delete revision" }));
  expect(screen.getByRole("dialog")).toHaveTextContent("It is pinned in production");
});

test("offers Promote only for a revision some group doesn't pin yet", () => {
  renderRevisions();
  expect(screen.getByRole("button", { name: "Promote revision 2.0.0" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Promote revision 1.0.0" })).not.toBeInTheDocument();
});

test("has no axe violations", async () => {
  const { container } = renderRevisions();
  expect(await axe(container)).toHaveNoViolations();
});
