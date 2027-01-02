import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "@/test/axe";
import type { EnvironmentComparison } from "@/lib/cinc/compare-environments";
import type { NodeComparison } from "@/lib/cinc/compare-nodes";
import { EnvironmentComparisonView } from "./environment-comparison";
import { NodeComparisonView } from "./node-comparison";
import { SideSelects } from "./side-selects";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

it("changes one side and keeps the other", async () => {
  render(
    <SideSelects from="" to="b" labels={["First node", "Second node"]}>
      <option value="a">a</option>
      <option value="b">b</option>
    </SideSelects>,
  );
  await userEvent.selectOptions(screen.getByLabelText("First node"), "a");
  expect(push).toHaveBeenCalledWith("?from=a&to=b", { scroll: false });
});

describe("EnvironmentComparisonView", () => {
  const comparison: EnvironmentComparison = {
    cookbooks: [
      { name: "nginx", from: { version: "2.0.0", pin: "= 2.0.0" }, to: { version: "1.0.0", pin: "= 1.0.0" }, difference: "older" },
      { name: "users", from: { version: "2.1.0", pin: "= 2.1.0" }, to: { version: "2.1.0", pin: null }, difference: "unpinned-to" },
      { name: "ssl", from: { version: "8.0.0", pin: "~> 8" }, to: { version: "8.0.0", pin: "~> 8" }, difference: "same" },
    ],
    unpinned: ["users"],
    attributes: [],
  };
  const view = (showSame: boolean) => (
    <EnvironmentComparisonView
      comparison={comparison}
      from="staging"
      to="production"
      showSame={showSame}
      showSameHref="?same=1"
      hideSameHref="?"
    />
  );

  it("warns about unpinned cookbooks and hides the ones that match", async () => {
    const { container } = render(view(false));
    expect(screen.getByText("The next upload of users goes straight to production")).toBeInTheDocument();
    expect(screen.getByRole("row", { name: /nginx/ })).toHaveTextContent("Older in production");
    expect(screen.queryByRole("row", { name: /ssl/ })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Show the 1 that matches" })).toHaveAttribute("href", "?same=1");
    expect(await axe(container)).toHaveNoViolations();
  });

  it("shows them on request", () => {
    render(view(true));
    expect(screen.getByRole("row", { name: /ssl/ })).toHaveTextContent("Same");
  });
});

describe("NodeComparisonView", () => {
  const comparison: NodeComparison = {
    basics: [
      { label: "Environment", from: "production", to: "production" },
      { label: "Kernel", from: "6.8", to: "6.9", mono: true },
    ],
    tags: { from: ["db"], to: ["db"], same: true },
    runList: [
      { item: "role[base]", change: "same" },
      { item: "recipe[pg]", change: "added" },
    ],
    cookbooks: [
      { name: "pg", from: "2.0.0", to: "1.9.0", older: "to" },
      { name: "x", from: "1.0.0", to: "1.0.0", older: null },
    ],
    attributes: [],
    sameAttributes: [{ path: "pg.max", level: "default", value: 100 }],
  };
  const side = (name: string) => ({ name, ohaiTime: 1000, activity: "ok" as const });
  const view = (showAll: boolean) => (
    <NodeComparisonView
      comparison={comparison}
      from={side("a")}
      to={side("b")}
      now={1_060_000}
      showAll={showAll}
      showAllHref="?all=1"
      differencesHref="?"
    />
  );

  it("shows what differs and sums up the rest", async () => {
    const { container } = render(view(false));
    expect(screen.getByText(/The environment and 1 cookbook match\./)).toBeInTheDocument();
    expect(screen.getByRole("row", { name: /pg/ })).toHaveTextContent("Older on b");
    expect(screen.getByText("only on b")).toBeInTheDocument();
    expect(screen.queryByRole("row", { name: /Environment/ })).not.toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("shows everything on request", () => {
    render(view(true));
    expect(screen.getByRole("row", { name: /^Environment/ })).toBeInTheDocument();
    expect(screen.getByRole("row", { name: /pg\.max/ })).toHaveTextContent("Same");
  });
});
