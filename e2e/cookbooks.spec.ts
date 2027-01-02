import { expect, test } from "@playwright/test";
import { ADMIN, ORG, login } from "./helpers";
import { scan } from "./axe";

test("reads a cookbook's files, and offers its recipes in a run list", async ({ page }) => {
  await login(page, ADMIN);
  await page.goto(`/orgs/${ORG}/cookbooks/nginx`);
  await expect(page.getByRole("button", { name: "Copy recipe[nginx::ssl]" })).toBeVisible();
  await expect(page.getByText("package 'nginx'")).toBeVisible();
  await page.getByRole("link", { name: "ssl.rb" }).click();
  await expect(page.getByText("include_recipe 'nginx'")).toBeVisible();
  // Opening a file scrolls down, which leaves a sidebar link half under the
  // sticky header; axe would measure only the half that shows.
  await page.evaluate(() => window.scrollTo(0, 0));
  await scan(page);

  await page.goto(`/orgs/${ORG}/nodes/seed-web01/run-list`);
  await page.getByRole("button", { name: /edit run list/i }).click();
  const box = page.getByRole("combobox", { name: "Add a recipe or role" });
  await box.fill("ssl");
  await expect(page.getByRole("option", { name: /recipe\[nginx::ssl\]/ })).toContainText("nginx 1.2.0");
  await scan(page);
  await box.press("Enter");
  await expect(page.getByRole("button", { name: "Remove recipe[nginx::ssl]" })).toBeVisible();
});

test("the clients page says how each client signs", async ({ page }) => {
  await login(page, ADMIN);
  await page.goto(`/orgs/${ORG}/clients/new`);
  await page.getByLabel("Name").fill(`e2e-signer-${Date.now()}`);
  await page.getByRole("button", { name: "Create client" }).click();
  await expect(page.getByLabel(/^Private key for/)).toBeVisible();
  await page.goto(`/orgs/${ORG}/clients`);
  await expect(page.getByRole("heading", { name: "Request signing" })).toBeVisible();
  await expect(page.getByText("Not heard from").first()).toBeVisible();
  await scan(page);
});
