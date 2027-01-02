import { expect, test } from "@playwright/test";
import { ADMIN, ORG, login } from "./helpers";
import { scan } from "./axe";

// The console ships a single (dark) theme, so one pass covers it.
test("login page has no WCAG AA violations", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await scan(page);
});

test("nodes list has no WCAG AA violations", async ({ page }) => {
  await login(page, ADMIN);
  await page.goto(`/orgs/${ORG}/nodes`);
  await expect(page.getByRole("link", { name: "seed-web01" })).toBeVisible();
  await scan(page);
});

test("bootstrap page has no WCAG AA violations", async ({ page }) => {
  await login(page, ADMIN);
  await page.goto(`/orgs/${ORG}/nodes/bootstrap`);
  await page.getByRole("button", { name: /I'm on the machine/ }).click();
  await expect(page.getByLabel("Name")).toBeVisible();
  await scan(page);
});

test("members page has no WCAG AA violations", async ({ page }) => {
  await login(page, ADMIN);
  await page.goto(`/orgs/${ORG}/members`);
  await expect(page.getByRole("heading", { level: 1, name: "Members" })).toBeVisible();
  await page.getByRole("button", { name: /account menu/ }).click();
  await scan(page);
});

test("filtered dashboard has no WCAG AA violations", async ({ page }) => {
  await login(page, ADMIN);
  await page.goto(`/orgs/${ORG}`);
  const missing = page.getByRole("button", { name: /^(Missing|Offline)/ });
  await missing.click();
  await expect(missing).toHaveAttribute("aria-pressed", "true");
  await scan(page);
});

test("node page has no WCAG AA violations", async ({ page }) => {
  await login(page, ADMIN);
  await page.goto(`/orgs/${ORG}/nodes/seed-web01`);
  await expect(page.getByText("This node is registered but not fully managed.")).toBeVisible();
  await scan(page);
});

test("not-found page has no WCAG AA violations", async ({ page }) => {
  await login(page, ADMIN);
  await page.goto("/no-such-page");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await scan(page);
});
