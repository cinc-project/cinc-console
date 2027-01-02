import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { axe } from "@/test/axe";
import type { CookbookUsage } from "@/lib/cinc/used-by";
import { CookbookUsedBy } from "./cookbook-used-by";
import { cookbookInUse, cookbookVersionInUse, environmentInUse, needsText, roleInUse } from "./in-use";
import { RoleUsedBy } from "./used-by-field";

const nodes = (total: number) => ({ total, environments: [{ name: "production", count: total }] });

describe("delete warnings", () => {
  it("is silent when nothing uses it", () => {
    expect(roleInUse("acme", "base", { nodes: nodes(0), roles: [] })).toBeUndefined();
    expect(roleInUse("acme", "base", { nodes: null, roles: null })).toBeUndefined();
    expect(environmentInUse("acme", "ci", { total: 0, withPolicy: 0 })).toBeUndefined();
  });

  it("names nodes and roles, and links to them", () => {
    expect(roleInUse("acme", "base", { nodes: nodes(59), roles: ["app-server"] })).toEqual({
      title: "base is still in use",
      detail:
        "59 nodes and the role app-server use it. Client runs on those nodes will fail until you remove it from their run lists.",
      links: [
        { label: "See the 59 nodes", href: "/orgs/acme/nodes?f=role%3Abase" },
        { label: "Open app-server", href: "/orgs/acme/roles/app-server" },
      ],
    });
    expect(roleInUse("acme", "base", { nodes: nodes(0), roles: ["app"] })?.detail).toBe(
      "The role app uses it. Client runs that include it will fail until you remove it from its run list.",
    );
  });

  it("tells policy nodes apart in an environment", () => {
    expect(environmentInUse("acme", "prod", { total: 3, withPolicy: 1 })?.detail).toBe(
      "3 nodes are in it. Client runs on the 2 without a policy will fail until you move them to another environment.",
    );
    expect(environmentInUse("acme", "prod", { total: 1, withPolicy: 1 })?.detail).toContain(
      "They all use a policy",
    );
  });

  it("counts environments in words", () => {
    expect(needsText({ cookbooks: ["nginx"], environments: ["a", "b"] })).toBe("nginx and both environments");
    expect(needsText({ cookbooks: [], environments: ["ci"] })).toBe("the environment ci");
    expect(needsText({ cookbooks: ["a", "b", "c"], environments: [] })).toBe("3 cookbooks");
  });
});

describe("cookbooks", () => {
  const usage: CookbookUsage = {
    dependents: [{ name: "nginx", versions: 4, of: 4, constraint: ">= 8.0" }],
    pins: [{ environment: "production", constraint: "~> 8.6" }],
    nodes: 2,
  };
  const needs = { cookbooks: ["nginx"], environments: ["production"] };
  const none = { cookbooks: [], environments: [] };
  const standing = { constrained: needs, unsatisfied: none, stranded: needs, satisfying: 1 };

  it("lists what uses it", async () => {
    const { container } = render(
      <CookbookUsedBy org="acme" name="openssl" version="8.6.2" usage={usage} standing={standing} />,
    );
    expect(
      screen.getByText("8.6.2 is the only version that satisfies nginx and the environment production."),
    ).toBeInTheDocument();
    expect(screen.getByRole("row", { name: /nginx/ })).toHaveTextContent("in all 4 versions>= 8.0");
    expect(screen.getByRole("link", { name: "2 nodes" })).toHaveAttribute(
      "href",
      "/orgs/acme/nodes?f=cookbook%3Aopenssl+8.6.2",
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it("warns about a version only when something would be left without", () => {
    expect(cookbookVersionInUse("acme", "openssl", "8.6.2", usage, standing)?.detail).toBe(
      "It's the only version that satisfies nginx and the environment production. 2 nodes used it in their last run.",
    );
    expect(
      cookbookVersionInUse("acme", "openssl", "8.6.2", { ...usage, nodes: 0 }, { ...standing, stranded: none }),
    ).toBeUndefined();
    expect(cookbookInUse("acme", "openssl", usage, standing)?.detail).toBe(
      "Nginx and the environment production need it.",
    );
  });
});

it("shows a role's use in its overview, and what couldn't be read", async () => {
  const { container, rerender } = render(
    <dl>
      <RoleUsedBy org="acme" role="base" usage={{ nodes: nodes(59), roles: ["app"] }} />
    </dl>,
  );
  expect(container).toHaveTextContent("59 nodes and the role app");
  expect(container).toHaveTextContent("Nodes by environment: production 59");
  expect(await axe(container)).toHaveNoViolations();
  rerender(
    <dl>
      <RoleUsedBy org="acme" role="base" usage={{ nodes: null, roles: [] }} />
    </dl>,
  );
  expect(container).toHaveTextContent("The nodes that use it couldn't be read.");
});
