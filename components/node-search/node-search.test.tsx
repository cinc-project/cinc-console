import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "@/test/axe";
import type { FoundNode } from "@/lib/cinc/search-nodes";
import type { NodeSearch as Search } from "@/lib/node-query";
import { NoNodes } from "./no-nodes";
import { NodeSearch } from "./node-search";
import { NodesHeader } from "./nodes-header";
import type { RunBatch } from "./use-bulk-run";

const { push, replace, refresh } = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace, refresh }),
  usePathname: () => "/orgs/acme/nodes",
  useSearchParams: () => new URLSearchParams(),
}));

beforeEach(() => {
  push.mockClear();
  replace.mockClear();
  refresh.mockClear();
  runBatch.mockReset();
});

const NOW = 1_800_000_000_000;
const node = (name: string, over: Partial<FoundNode> = {}): FoundNode => ({
  name,
  status: "ok",
  environment: "production",
  policyGroup: null,
  policyName: null,
  revision: null,
  emptyRunList: false,
  ip: "10.0.0.1",
  platform: "ubuntu",
  platformVersion: "22.04",
  clientVersion: "19.3.15",
  ohaiTime: NOW / 1000 - 180,
  lastContact: null,
  ...over,
});
const all: Search = { text: "", filters: [], query: null };
const found = (nodes: FoundNode[], total = 128) => ({ nodes, total });
const runBatch = vi.fn<RunBatch>();
const element = (search: Search, result: Parameters<typeof NodeSearch>[0]["result"]) => (
  <NodeSearch
    search={search}
    result={result}
    generatedAt={NOW}
    basePath="/orgs/acme/nodes"
    loadChoices={async () => ["production", "staging"]}
    loadClientNames={async () => ["web-01", "web-02"]}
    runBatch={runBatch}
  />
);
const table = () => within(screen.getByRole("table"));

describe("NodeSearch", () => {
  it("shows the matches, and how many of the org's nodes they are", () => {
    render(element(all, found([node("web-02", { status: "behind" }), node("web-01")])));
    expect(screen.getByText("2 of 128 nodes")).toBeInTheDocument();
    expect(table().getAllByRole("link").map((a) => a.textContent)).toEqual(["web-01", "web-02"]);
    const row = table().getByRole("link", { name: "web-02" }).closest("tr");
    expect(row).toHaveTextContent("Behindproduction10.0.0.1UbuntuUbuntu 22.043 min ago");
  });

  it("searches as you type", async () => {
    render(element(all, found([])));
    await userEvent.type(screen.getByRole("searchbox", { name: "Name or IP address" }), "web");
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith("/orgs/acme/nodes?name=web", { scroll: false }),
    );
    expect(replace).toHaveBeenCalledTimes(1);
  });

  it("adds a filter from the panel", async () => {
    render(element(all, found([])));
    await userEvent.click(screen.getByRole("button", { name: "Add filter" }));
    await userEvent.click(screen.getByRole("button", { name: "Environment" }));
    const value = screen.getByLabelText("Environment");
    expect(value).toHaveFocus();
    await userEvent.type(value, "production{Enter}");
    expect(push).toHaveBeenCalledWith("/orgs/acme/nodes?f=environment%3Aproduction", {
      scroll: false,
    });
    expect(screen.getByRole("button", { name: "Add filter" })).toHaveFocus();
  });

  it("explains a filter value it can't use", async () => {
    render(element(all, found([])));
    await userEvent.click(screen.getByRole("button", { name: "Add filter" }));
    await userEvent.click(screen.getByRole("button", { name: "Client version" }));
    await userEvent.type(screen.getByLabelText("Client version"), "new{Enter}");
    expect(screen.getByRole("alert")).toHaveTextContent("Use a version");
    expect(push).not.toHaveBeenCalled();
  });

  it("removes one filter, or all", async () => {
    const search: Search = {
      ...all,
      filters: [
        { key: "environment", value: "production" },
        { key: "status", value: "failing" },
      ],
    };
    render(element(search, found([])));
    await userEvent.click(screen.getByRole("button", { name: "Remove Status Runs likely failing" }));
    expect(push).toHaveBeenLastCalledWith("/orgs/acme/nodes?f=environment%3Aproduction", {
      scroll: false,
    });
    await userEvent.click(screen.getByRole("button", { name: "Clear all" }));
    expect(push).toHaveBeenLastCalledWith("/orgs/acme/nodes", { scroll: false });
  });

  it("turns filters into a query to start from", async () => {
    render(element({ ...all, filters: [{ key: "environment", value: "qa" }] }, found([])));
    await userEvent.click(screen.getByRole("button", { name: "Query" }));
    expect(push).toHaveBeenCalledWith("/orgs/acme/nodes?query=chef_environment%3Aqa", {
      scroll: false,
    });
  });

  it("keeps the last results under an invalid query", async () => {
    const good: Search = { ...all, query: "platform:ubuntu" };
    const { rerender, container } = render(element(good, found([node("web-01")])));
    rerender(element({ ...all, query: "platform:(ubuntu" }, { invalid: true }));
    expect(screen.getByRole("alert")).toHaveTextContent("couldn't read this query");
    expect(screen.getByText("Your last results are still below.")).toBeInTheDocument();
    expect(table().getByRole("link", { name: "web-01" })).toBeInTheDocument();
    expect(screen.queryByText("1 of 128 nodes")).not.toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("pages long results", async () => {
    const many = Array.from({ length: 120 }, (_, i) => node(`n${String(i).padStart(3, "0")}`));
    render(element(all, found(many, 120)));
    expect(screen.getByText("1–50 of 120")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(table().getByRole("link", { name: "n050" })).toBeInTheDocument();
  });

  it("has no axe violations with the filter panel open", async () => {
    const { container } = render(element(all, found([node("web-01")])));
    await userEvent.click(screen.getByRole("button", { name: "Add filter" }));
    expect(await axe(container)).toHaveNoViolations();
    await userEvent.click(screen.getByRole("button", { name: "Policy" }));
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("NodesHeader", () => {
  const links = { createHref: "/new", bootstrapHref: "/bootstrap" };
  it("offers the export and both ways to add a node", async () => {
    render(<NodesHeader {...links} exportHref="/export?name=web" />);
    expect(screen.getByRole("link", { name: "Export CSV" })).toHaveAttribute(
      "href",
      "/export?name=web",
    );
    expect(screen.getByRole("link", { name: "Bootstrap a node" })).toHaveAttribute(
      "href",
      "/bootstrap",
    );
    await userEvent.click(screen.getByRole("button", { name: "More ways to add a node" }));
    expect(screen.getByRole("link", { name: /Create node only/ })).toHaveAttribute("href", "/new");
  });

  it("offers a call to action when the org has no nodes", async () => {
    const { container } = render(<NoNodes {...links} />);
    expect(screen.getByRole("heading", { name: "No nodes yet" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Bootstrap a node" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Or create a node record by hand" })).toHaveAttribute(
      "href",
      "/new",
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("bulk actions", () => {
  const three = found([
    node("web-01"),
    node("web-02", { policyName: "web" }),
    node("web-03", { environment: "staging" }),
  ]);
  const pick = (name: string) => userEvent.click(table().getByRole("checkbox", { name: `Select ${name}` }));

  it("offers Compare for exactly two nodes", async () => {
    render(element(all, three));
    await pick("web-01");
    expect(screen.queryByRole("link", { name: "Compare" })).not.toBeInTheDocument();
    await pick("web-02");
    expect(screen.getByRole("link", { name: "Compare" })).toHaveAttribute(
      "href",
      "/orgs/acme/nodes/compare?from=web-01&to=web-02",
    );
  });

  it("deletes after the count is typed, and says which ones failed", async () => {
    runBatch.mockResolvedValueOnce({
      results: [
        { name: "web-01", done: true },
        { name: "web-02", error: "forbidden" },
      ],
    });
    const { container } = render(element(all, three));
    await pick("web-01");
    await pick("web-02");
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    const dialog = within(screen.getByRole("dialog", { name: "Delete 2 nodes?" }));
    expect(await dialog.findByRole("checkbox", { name: "Also delete their 2 clients" })).toBeChecked();
    const submit = dialog.getByRole("button", { name: "Delete 2 nodes" });
    expect(submit).toBeDisabled();
    await userEvent.type(dialog.getByLabelText("Type 2 to confirm"), "2");
    expect(await axe(container)).toHaveNoViolations();
    await userEvent.click(submit);
    const op = { kind: "delete", alsoClients: true };
    expect(runBatch).toHaveBeenCalledWith(["web-01", "web-02"], op);
    const result = await screen.findByRole("alert");
    expect(result).toHaveTextContent("Deleted 1 of 2 nodes");
    expect(result).toHaveTextContent("web-02 wasn't deleted: you don't have permission.");
    expect(screen.getByRole("group", { name: "Result of the last action" })).toHaveFocus();
    expect(refresh).toHaveBeenCalledTimes(1);
    // The search may still find it for a moment.
    expect(table().queryByRole("link", { name: "web-01" })).not.toBeInTheDocument();
    expect(screen.getByText("2 of 127 nodes")).toBeInTheDocument();

    runBatch.mockResolvedValueOnce({ results: [{ name: "web-02", done: true }] });
    await userEvent.click(screen.getByRole("button", { name: "Try web-02 again" }));
    expect(runBatch).toHaveBeenLastCalledWith(["web-02"], op);
    expect(await screen.findByText("Deleted 1 node")).toBeInTheDocument();
  });

  it("moves only the nodes an environment applies to", async () => {
    runBatch.mockResolvedValueOnce({ results: [{ name: "web-01", done: true }] });
    render(element(all, three));
    await userEvent.click(screen.getByRole("checkbox", { name: "Select every node on this page" }));
    await userEvent.click(screen.getByRole("button", { name: "Move to environment" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText("1 node will be skipped")).toBeInTheDocument();
    await dialog.findByRole("option", { name: "staging" });
    await userEvent.selectOptions(dialog.getByLabelText("Environment"), "staging");
    expect(dialog.getByText("production → staging")).toBeInTheDocument();
    expect(dialog.getByText("Already there")).toBeInTheDocument();
    await userEvent.click(dialog.getByRole("button", { name: "Move 1 node" }));
    expect(runBatch).toHaveBeenCalledWith(["web-01"], { kind: "move", environment: "staging" });
  });

  it("sends large selections in batches and stops when a request fails", async () => {
    const many = Array.from({ length: 60 }, (_, i) => node(`n-${String(i).padStart(2, "0")}`));
    runBatch
      .mockImplementationOnce(async (names) => ({
        results: names.map((name) => ({ name, done: true as const })),
      }))
      .mockRejectedValueOnce(new Error("offline"));
    render(element(all, found(many, 60)));
    await userEvent.click(screen.getByRole("checkbox", { name: "Select every node on this page" }));
    expect(screen.getByText("50 selected")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Select all 60" }));
    await userEvent.click(screen.getByRole("button", { name: "Add tag" }));
    const dialog = within(screen.getByRole("dialog"));
    await userEvent.type(dialog.getByLabelText("Tag"), "canary");
    await userEvent.click(dialog.getByRole("button", { name: "Add tag" }));
    const result = await screen.findByRole("alert");
    expect(result).toHaveTextContent("Tagged 25 of 60 nodes with canary");
    expect(runBatch.mock.calls.map(([names]) => names.length)).toEqual([25, 25]);
    expect(screen.getByRole("button", { name: "Try 35 nodes again" })).toBeInTheDocument();
  });
});
