import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "@/test/axe";
import type { FoundNode } from "@/lib/cinc/search-nodes";
import type { NodeSearch as Search } from "@/lib/node-query";
import { NoNodes } from "./no-nodes";
import { NodeSearch } from "./node-search";
import { NodesHeader } from "./nodes-header";

const { push, replace } = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace }),
  usePathname: () => "/orgs/acme/nodes",
  useSearchParams: () => new URLSearchParams(),
}));

beforeEach(() => {
  push.mockClear();
  replace.mockClear();
});

const NOW = 1_800_000_000_000;
const node = (name: string, over: Partial<FoundNode> = {}): FoundNode => ({
  name,
  status: "ok",
  environment: "production",
  policyGroup: null,
  policyName: null,
  revision: null,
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
const element = (search: Search, result: Parameters<typeof NodeSearch>[0]["result"]) => (
  <NodeSearch
    search={search}
    result={result}
    generatedAt={NOW}
    basePath="/orgs/acme/nodes"
    loadChoices={async () => ["production", "staging"]}
  />
);
const table = () => within(screen.getByRole("table"));

describe("NodeSearch", () => {
  it("shows the matches, and how many of the org's nodes they are", () => {
    render(element(all, found([node("web-02", { status: "behind" }), node("web-01")])));
    expect(screen.getByText("2 of 128 nodes")).toBeInTheDocument();
    expect(table().getAllByRole("link").map((a) => a.textContent)).toEqual(["web-01", "web-02"]);
    const row = table().getByRole("link", { name: "web-02" }).closest("tr");
    expect(row).toHaveTextContent("Behindproduction10.0.0.1Ubuntu 22.043 min ago");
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
    await userEvent.click(screen.getByRole("button", { name: "+ Add filter" }));
    await userEvent.click(screen.getByRole("button", { name: "Environment" }));
    const value = screen.getByLabelText("Environment");
    expect(value).toHaveFocus();
    await userEvent.type(value, "production{Enter}");
    expect(push).toHaveBeenCalledWith("/orgs/acme/nodes?f=environment%3Aproduction", {
      scroll: false,
    });
    expect(screen.getByRole("button", { name: "+ Add filter" })).toHaveFocus();
  });

  it("explains a filter value it can't use", async () => {
    render(element(all, found([])));
    await userEvent.click(screen.getByRole("button", { name: "+ Add filter" }));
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
    await userEvent.click(screen.getByRole("button", { name: "Remove Status Likely failing" }));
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
    await userEvent.click(screen.getByRole("button", { name: "+ Add filter" }));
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
    await userEvent.click(screen.getByRole("button", { name: /Create node only/ }));
    expect(push).toHaveBeenCalledWith("/new");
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
