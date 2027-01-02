import { beforeEach, expect, test, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "@/test/axe";
import { parseManifest } from "@/lib/cinc/cookbook-manifest";
import type { FileContents } from "@/lib/cinc/cookbook-file";
import { CookbookActions } from "./cookbook-actions";
import { CookbookContents } from "./cookbook-contents";
import { VersionSelect } from "./version-select";

const { push, refresh } = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));
beforeEach(() => push.mockClear());

const manifest = parseManifest("nginx", {
  metadata: { dependencies: { openssl: ">= 8.0" }, platforms: { ubuntu: ">= 20.04" } },
  recipes: [{ name: "default.rb", path: "recipes/default.rb", url: "https://s/1" }],
  root_files: [{ name: "logo.png", path: "logo.png", url: "https://s/2" }],
});
const renderContents = (contents: FileContents) =>
  render(
    <CookbookContents
      manifest={manifest}
      file={manifest.files[0]}
      contents={contents}
      fileHref={(p) => `?file=${p}`}
    />,
  );

test("shows what a version offers and needs, and the open file", async () => {
  const { container } = renderContents({ text: "package 'nginx'" });
  expect(screen.getByRole("button", { name: "Copy recipe[nginx]" })).toBeInTheDocument();
  expect(screen.getByText("openssl").closest("li")).toHaveTextContent(">= 8.0");
  expect(screen.getByText("Ubuntu").closest("li")).toHaveTextContent(">= 20.04");
  const files = within(screen.getByRole("navigation", { name: "Files" }));
  expect(files.getByRole("link", { name: "default.rb" })).toHaveAttribute("aria-current", "true");
  expect(files.getByRole("link", { name: "logo.png" })).toHaveAttribute("href", "?file=logo.png");
  expect(screen.getByRole("region", { name: "Contents of recipes/default.rb" })).toHaveTextContent(
    "package 'nginx'",
  );
  expect(container.innerHTML).not.toContain("https://s/");
  expect(await axe(container)).toHaveNoViolations();
});

test("says why a file isn't shown", () => {
  renderContents({ tooLarge: true, bytes: 300 * 1024 });
  expect(screen.getByText("This file is 300 KB, too large to show here.")).toBeInTheDocument();
});

test("switches version", async () => {
  render(<VersionSelect versions={["2.0.0", "1.0.0"]} current="2.0.0" />);
  await userEvent.selectOptions(screen.getByLabelText("Version"), "1.0.0");
  expect(push).toHaveBeenCalledWith("?version=1.0.0", { scroll: false });
});

const ok = async () => ({ ok: true as const });
const actions = (over: Partial<Parameters<typeof CookbookActions>[0]> = {}) => (
  <CookbookActions
    org="acme"
    name="nginx"
    version="2.0.0"
    versions={2}
    onDeleteVersion={ok}
    onDeleteCookbook={ok}
    {...over}
  />
);

test("deletes one version and stays on the cookbook", async () => {
  render(actions());
  await userEvent.click(screen.getByRole("button", { name: "More cookbook actions" }));
  await userEvent.click(screen.getByRole("button", { name: "Delete version 2.0.0" }));
  const dialog = within(screen.getByRole("dialog", { name: "Delete version 2.0.0?" }));
  await userEvent.click(dialog.getByRole("button", { name: "Delete version" }));
  expect(push).toHaveBeenCalledWith("/orgs/acme/cookbooks/nginx");
});

test("deletes the whole cookbook from the menu and returns to the list", async () => {
  render(actions());
  await userEvent.click(screen.getByRole("button", { name: "More cookbook actions" }));
  await userEvent.click(screen.getByRole("button", { name: /Delete cookbook/ }));
  await userEvent.click(screen.getByRole("button", { name: "Delete all 2 versions" }));
  expect(push).toHaveBeenCalledWith("/orgs/acme/cookbooks");
});

test("explains a 403", async () => {
  render(actions({ onDeleteVersion: async () => ({ error: "forbidden" }) }));
  await userEvent.click(screen.getByRole("button", { name: "More cookbook actions" }));
  await userEvent.click(screen.getByRole("button", { name: "Delete version 2.0.0" }));
  await userEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", { name: "Delete version" }),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent("You don't have permission");
});
