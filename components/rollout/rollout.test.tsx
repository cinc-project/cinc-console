import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "@/test/axe";
import { rolloutOf, type PolicyNode } from "@/lib/cinc/rollout";
import { compareLocks, parsePolicyLock } from "@/lib/cinc/policy-lock";
import type { ActionResult } from "@/lib/cinc/action";
import { DeleteGroupButton } from "./delete-group-button";
import { LockComparisonView } from "./lock-comparison";
import { LockDetails } from "./lock-details";
import { PinnedPolicy } from "./pinned-policy";
import { PromoteButton, type PromoteActions } from "./promote-dialog";
import { WhereItRuns } from "./where-it-runs";

const { push, refresh } = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));

const NOW = 1_800_000_000_000;
const OLD = "a".repeat(64);
const NEW = "b".repeat(64);
const OTHER = "c".repeat(64);

const onPreview = vi.fn<PromoteActions["onPreview"]>();
const onPromote = vi.fn<PromoteActions["onPromote"]>();
const promote = { onPreview, onPromote };

beforeEach(() => {
  push.mockClear();
  refresh.mockClear();
  onPreview.mockReset().mockResolvedValue({
    data: {
      pin: OLD,
      summary: "1 cookbook version change.",
      nodes: { total: 50, behind: 8 },
    },
  });
  onPromote.mockReset().mockResolvedValue({ ok: true });
});

const node = (name: string, over: Partial<PolicyNode> = {}): PolicyNode => ({
  name,
  policyName: "web-app",
  policyGroup: "production",
  revision: OLD,
  ohaiTime: NOW / 1000 - 60,
  ...over,
});

describe("promotion", () => {
  const open = async () => {
    render(
      <PromoteButton
        {...promote}
        org="acme"
        policy="web-app"
        label="Promote"
        revision={NEW}
        groups={[
          { name: "staging", revision: NEW },
          { name: "production", revision: OLD },
        ]}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Promote" }));
    return within(screen.getByRole("dialog", { name: "Promote web-app" }));
  };

  it("offers a group that lacks the revision first, and says what will change", async () => {
    const dialog = await open();
    expect(dialog.getByLabelText("Policy group")).toHaveValue("production");
    expect(await dialog.findByText(/1 cookbook version change/)).toBeInTheDocument();
    expect(dialog.getByText("50 nodes").closest("p")).toHaveTextContent(
      "50 nodes in production pick this up on their next run. 8 of them haven't finished the current revision yet.",
    );
  });

  it("promotes against the pin the user saw", async () => {
    const dialog = await open();
    await dialog.findByText(/1 cookbook version change/);
    await userEvent.click(dialog.getByRole("button", { name: "Promote to production" }));
    expect(onPromote).toHaveBeenCalledWith("production", NEW, OLD);
    expect(refresh).toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("stops on a conflict, and goes on only from the new pin", async () => {
    onPromote.mockResolvedValueOnce({ conflict: { pin: OTHER } });
    const dialog = await open();
    await dialog.findByText(/1 cookbook version change/);
    await userEvent.click(dialog.getByRole("button", { name: "Promote to production" }));
    expect(await dialog.findByRole("alert")).toHaveTextContent("Nothing was promoted");
    expect(refresh).not.toHaveBeenCalled();
    await userEvent.click(dialog.getByRole("button", { name: "Promote to production" }));
    expect(onPromote).toHaveBeenLastCalledWith("production", NEW, OTHER);
  });

  it("can't promote to a group that already has it", async () => {
    onPreview.mockResolvedValue({ data: { pin: NEW, summary: null, nodes: null } });
    const dialog = await open();
    await userEvent.selectOptions(dialog.getByLabelText("Policy group"), "staging");
    expect(await dialog.findByText(/already pins this revision/)).toBeInTheDocument();
    expect(dialog.getByRole("button", { name: "Promote to staging" })).toBeDisabled();
  });

  it("explains a 403 and stays open", async () => {
    onPromote.mockResolvedValueOnce({ error: "forbidden" });
    const dialog = await open();
    await dialog.findByText(/1 cookbook version change/);
    await userEvent.click(dialog.getByRole("button", { name: "Promote to production" }));
    expect(await dialog.findByText(/You need update permission/)).toBeInTheDocument();
  });

  it("has no axe violations", async () => {
    await open();
    await screen.findByText(/1 cookbook version change/);
    expect(await axe(document.body)).toHaveNoViolations();
  });
});

describe("WhereItRuns", () => {
  it("counts the nodes on each group's pin and links to the ones behind", async () => {
    const rollout = rolloutOf([node("a"), node("b", { revision: OTHER })], OLD, null, NOW);
    const { container } = render(
      <WhereItRuns
        org="acme"
        policy="web-app"
        items={[{ group: "production", revision: OLD, rollout }]}
        groups={[{ name: "production", revision: OLD }]}
        promote={promote}
      />,
    );
    expect(screen.getByText(/of 2 nodes on it/)).toHaveTextContent("1of 2 nodes on it");
    expect(screen.getByRole("link", { name: "See the 1 behind in production" })).toHaveAttribute(
      "href",
      "/orgs/acme/policy_groups/production",
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("PinnedPolicy", () => {
  const onRemove = vi.fn<() => Promise<ActionResult>>();
  beforeEach(() => void onRemove.mockReset().mockResolvedValue({ ok: true }));
  const renderIt = () =>
    render(
      <PinnedPolicy
        org="acme"
        group="production"
        policy="web-app"
        revision={OLD}
        rollout={rolloutOf([node("ok-01"), node("late-01", { revision: OTHER })], OLD, null, NOW)}
        now={NOW}
        groups={[{ name: "production", revision: OLD }]}
        revisions={[OLD, NEW]}
        promote={promote}
        onRemove={onRemove}
      />,
    );

  it("links the policy and its revision", () => {
    renderIt();
    expect(screen.getByRole("link", { name: "web-app" })).toHaveAttribute(
      "href",
      "/orgs/acme/policies/web-app",
    );
    expect(
      screen.getAllByRole("link").map((a) => a.getAttribute("href")),
    ).toContain(`/orgs/acme/policies/web-app/revisions/${OLD}`);
  });

  it("lists only the nodes behind until asked for all", async () => {
    renderIt();
    const table = within(screen.getByRole("table"));
    expect(table.getByRole("link", { name: "late-01" })).toBeInTheDocument();
    expect(table.queryByRole("link", { name: "ok-01" })).not.toBeInTheDocument();
    await userEvent.click(screen.getAllByRole("button", { name: "Show all 2 nodes" })[0]);
    expect(table.getByRole("link", { name: "ok-01" })).toBeInTheDocument();
  });

  it("shows a phone the first few behind, then the rest, then every node", async () => {
    const nodes = Array.from({ length: 7 }, (_, i) =>
      node(`n${i}`, { revision: i < 6 ? OTHER : OLD }),
    );
    render(
      <PinnedPolicy
        org="acme"
        group="production"
        policy="web-app"
        revision={OLD}
        rollout={rolloutOf(nodes, OLD, null, NOW)}
        now={NOW}
        groups={[]}
        revisions={[OLD]}
        promote={promote}
        onRemove={onRemove}
      />,
    );
    const items = () =>
      within(screen.getByRole("list", { name: "Nodes running web-app" })).getAllByRole("listitem");
    expect(items()).toHaveLength(4);
    await userEvent.click(screen.getByRole("button", { name: "Show all 6" }));
    expect(items()).toHaveLength(6);
    // The table has its own button; both are in the DOM and CSS shows one.
    await userEvent.click(screen.getAllByRole("button", { name: "Show all 7 nodes" })[1]);
    expect(items()).toHaveLength(7);
  });

  it("removes the policy after confirming", async () => {
    renderIt();
    await userEvent.click(screen.getByRole("button", { name: "Remove web-app from production" }));
    await userEvent.click(screen.getByRole("button", { name: "Remove from group" }));
    expect(onRemove).toHaveBeenCalled();
    expect(refresh).toHaveBeenCalled();
  });

  it("explains a 403", async () => {
    onRemove.mockResolvedValueOnce({ error: "forbidden" });
    renderIt();
    await userEvent.click(screen.getByRole("button", { name: "Remove web-app from production" }));
    await userEvent.click(screen.getByRole("button", { name: "Remove from group" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You don't have permission to change this policy group.",
    );
  });

  it("has no axe violations", async () => {
    const { container } = renderIt();
    expect(await axe(container)).toHaveNoViolations();
  });
});

it("deletes a group after confirming and returns to the list", async () => {
  const onDelete = vi.fn(async () => ({ ok: true as const }));
  render(<DeleteGroupButton org="acme" group="production" pins={2} onDelete={onDelete} />);
  await userEvent.click(screen.getByRole("button", { name: "Delete group" }));
  const dialog = screen.getByRole("dialog", { name: /delete policy group production/i });
  expect(dialog).toHaveTextContent("unpins all 2 of its policies");
  await userEvent.click(within(dialog).getByRole("button", { name: "Delete group" }));
  expect(onDelete).toHaveBeenCalled();
  expect(push).toHaveBeenCalledWith("/orgs/acme/policy_groups");
});

describe("locks", () => {
  const from = parsePolicyLock({
    run_list: ["recipe[web::default]"],
    cookbook_locks: { web: { version: "1.0.0", identifier: "x" } },
    default_attributes: { web: { port: 80 } },
  });
  const to = parsePolicyLock({
    run_list: ["recipe[web::default]", "recipe[web::tls]"],
    cookbook_locks: { web: { version: "1.1.0", identifier: "y" } },
    default_attributes: { web: { port: 443 } },
  });

  it("shows a lock's run list, cookbooks and attributes", async () => {
    const { container } = render(<LockDetails lock={from} />);
    expect(screen.getByText("recipe[web::default]")).toBeInTheDocument();
    expect(screen.getByText("1.0.0")).toBeInTheDocument();
    expect(screen.getByText("80")).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("shows what differs between two", async () => {
    const { container } = render(
      <LockComparisonView comparison={compareLocks(from, to)} from="production" to="staging" />,
    );
    expect(screen.getByText("1 changed, 0 unchanged")).toBeInTheDocument();
    expect(screen.getByText("Upgraded")).toBeInTheDocument();
    expect(container).toHaveTextContent("recipe[web::tls]");
    expect(container).toHaveTextContent("443");
    expect(await axe(container)).toHaveNoViolations();
  });
});
