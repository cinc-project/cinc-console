import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "@/test/axe";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/orgs/acme",
  useSearchParams: () => new URLSearchParams(),
}));

import { FleetDashboard } from "./fleet-dashboard";
import { buildSnapshot, type FleetNode } from "@/lib/cinc/fleet";

const NOW = 1_700_000_000_000;
const HOUR = 60 * 60 * 1000;

function node(over: Partial<FleetNode>): FleetNode {
  return {
    name: "n",
    ohaiTime: NOW / 1000,
    runList: ["recipe[base]"],
    policyName: null,
    policyGroup: null,
    chefVersion: "19.3.15",
    environment: "production",
    platform: "ubuntu",
    platformVersion: "24.04",
    ...over,
  };
}

const LIFECYCLE = { latestMajor: 19, latestVersion: "19.3.15", eolMajors: [17] };

const snapshot = buildSnapshot(
  [
    node({ name: "web01" }),
    node({ name: "k8s-2", environment: "_default" }),
    node({
      name: "nas01",
      ohaiTime: (NOW - 72 * HOUR) / 1000,
      chefVersion: "17.10.0",
    }),
    node({
      name: "pi-garage",
      ohaiTime: null,
      runList: [],
      environment: "_default",
      chefVersion: null,
      platform: null,
      platformVersion: null,
    }),
  ],
  NOW,
  LIFECYCLE,
);

function renderDashboard() {
  return render(<FleetDashboard org="acme" initial={snapshot} initialError={null} />);
}

// Each node renders twice — a phone card list and the sm+ table — with CSS
// showing one (jsdom applies no CSS), so scope queries to one layout.
const table = () => within(screen.getByRole("table"));
const cards = () => within(screen.getByRole("list", { name: "Fleet nodes" }));
const rowFor = (name: string) =>
  table().getByRole("link", { name }).closest("tr") as HTMLElement;

describe("FleetDashboard", () => {
  it("shows four tiles with their breakdowns", () => {
    renderDashboard();
    const recent = screen.getByRole("button", { name: /Checked in · last hour/ });
    expect(recent).toHaveTextContent("2"); // web01 + k8s-2
    expect(recent).toHaveTextContent("of 4 nodes");
    expect(screen.getByRole("button", { name: /Missing/ })).toHaveTextContent(
      "1 never",
    );
    expect(
      screen.getByRole("button", { name: /Unconfigured/ }),
    ).toHaveTextContent("1 no run list, 2 in _default");
  });

  it("lists every problem a node has as a Status chip", () => {
    renderDashboard();
    expect(within(rowFor("pi-garage")).getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "Never checked in",
      "Empty run list",
      "_default env",
    ]);
    expect(within(rowFor("nas01")).getByText("EOL client")).toBeInTheDocument();
    expect(within(rowFor("web01")).getByText("Healthy")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /Status/ })).toBeInTheDocument();
  });

  it("announces the counts but not the ticking update time", async () => {
    renderDashboard();
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent(/^4 nodes total$/);
    await userEvent.click(screen.getByRole("button", { name: /Missing/ }));
    expect(status).toHaveTextContent("4 nodes total, 2 in Missing nodes");
  });

  it("filters the list by the recent tile", async () => {
    renderDashboard();
    await userEvent.click(
      screen.getByRole("button", { name: /Checked in · last hour/ }),
    );
    expect(screen.getByText("Checked in within the hour")).toBeInTheDocument();
    expect(table().queryByRole("link", { name: "nas01" })).not.toBeInTheDocument();
    expect(table().getByRole("link", { name: "k8s-2" })).toBeInTheDocument();
    // The phone card list filters identically.
    expect(cards().queryByRole("link", { name: "nas01" })).not.toBeInTheDocument();
    expect(cards().getByRole("link", { name: "k8s-2" })).toBeInTheDocument();
  });

  it("describes the histogram buckets for screen readers", () => {
    renderDashboard();
    expect(
      screen.getByText("2 nodes last checked in under 30 minutes ago"),
    ).toBeInTheDocument();
    expect(screen.getByText("1 node never checked in")).toBeInTheDocument();
  });

  it("renders a phone card per node with chips and details", () => {
    renderDashboard();
    const card = cards().getByRole("link", { name: "nas01" }).closest("li") as HTMLElement;
    expect(card).toHaveTextContent("3 days ago");
    expect(within(card).getByText("Missing")).toBeInTheDocument();
    expect(within(card).getByText("EOL client")).toBeInTheDocument();
    expect(card).toHaveTextContent("production · Ubuntu 24.04 · 17.10.0");
  });

  it("offers a Sort by picker for the phone layout", () => {
    renderDashboard();
    const picker = screen.getByRole("combobox", { name: "Sort by" });
    expect(picker).toHaveDisplayValue("Last check-in, newest");
  });

  it("has no axe violations", async () => {
    const { container } = renderDashboard();
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("FleetDashboard with client contact", () => {
  const signing = {
    since: NOW - 8 * 24 * HOUR,
    clients: new Map([
      ["web01", { version: "1.3", lastSigned: NOW }],
      ["db-02", { version: "1.3", lastSigned: NOW - 3 * 60_000 }],
      ["old-01", { version: "1.3", lastSigned: NOW - 5 * 24 * HOUR }],
    ]),
  };
  const withContact = buildSnapshot(
    [
      node({ name: "web01" }),
      node({ name: "db-02", ohaiTime: (NOW - 96 * HOUR) / 1000 }),
      node({ name: "old-01", ohaiTime: (NOW - 120 * HOUR) / 1000 }),
    ],
    NOW,
    LIFECYCLE,
    signing,
  );
  const renderIt = () =>
    render(<FleetDashboard org="acme" initial={withContact} initialError={null} />);

  it("splits missing nodes into failing and offline", () => {
    renderIt();
    expect(screen.getByRole("button", { name: /Runs likely failing/ })).toHaveTextContent("1");
    expect(screen.getByRole("button", { name: /Offline/ })).toHaveTextContent(
      "No contact and no check-in",
    );
    expect(within(rowFor("db-02")).getByText("Runs likely failing")).toBeInTheDocument();
    expect(within(rowFor("old-01")).getByText("Offline")).toBeInTheDocument();
  });

  it("shows last contact once filtered to failing nodes", async () => {
    renderIt();
    await userEvent.click(screen.getByRole("button", { name: /Runs likely failing/ }));
    expect(screen.getByRole("columnheader", { name: /Last contact/ })).toBeInTheDocument();
    expect(rowFor("db-02")).toHaveTextContent("4 days ago");
    expect(rowFor("db-02")).toHaveTextContent("3 min ago");
    expect(table().queryByRole("link", { name: "web01" })).not.toBeInTheDocument();
  });

  it("has no axe violations", async () => {
    const { container } = renderIt();
    await userEvent.click(screen.getByRole("button", { name: /Runs likely failing/ }));
    expect(await axe(container)).toHaveNoViolations();
  });
});
