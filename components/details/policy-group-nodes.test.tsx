import { expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import { axe } from "@/test/axe";
import { PolicyGroupNodes } from "./policy-group-nodes";

const node = (name: string) => ({
  name,
  policyName: "gone",
  policyGroup: "production",
  revision: null,
  ohaiTime: null,
});

test("lists the nodes, capped, with the full count", () => {
  render(
    <PolicyGroupNodes
      org="acme"
      nodes={Array.from({ length: 60 }, (_, i) => node(`web${String(i).padStart(2, "0")}`))}
    />,
  );
  expect(screen.getByText("60 nodes, showing the first 50")).toBeInTheDocument();
  expect(screen.getAllByRole("link")).toHaveLength(50);
  expect(screen.getByRole("link", { name: "web00" })).toHaveAttribute(
    "href",
    "/orgs/acme/nodes/web00",
  );
});

test("shows the search error in place of the nodes", () => {
  render(<PolicyGroupNodes org="acme" nodes={[]} error="No permission." />);
  expect(screen.getByText("No permission.")).toBeInTheDocument();
});

test("has no axe violations", async () => {
  const { container } = render(<PolicyGroupNodes org="acme" nodes={[node("web01")]} />);
  expect(await axe(container)).toHaveNoViolations();
});
