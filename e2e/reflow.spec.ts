import { expect, test } from "@playwright/test";
import { ADMIN, ORG, login } from "./helpers";

// WCAG 1.4.10: at 320 CSS px (a 1280px window at 400% zoom) a wide table may
// scroll inside its own box, but the page itself must not scroll sideways.
test("pages with wide tables reflow at 320px", async ({ page }) => {
  await login(page, ADMIN);
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of [
    "/profile",
    `/orgs/${ORG}/permissions/organization`,
    `/orgs/${ORG}/permissions/nodes/seed-web01`,
  ]) {
    await page.goto(path);
    await expect(page.getByRole("table")).toBeVisible();
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width, path).toBeLessThanOrEqual(320);
  }
});

// 768px is where the sidebar appears, so it's the tightest fit for a wide table.
for (const size of [320, 768]) test(`rollout, search and cookbook pages reflow at ${size}px`, async ({ page }) => {
  await login(page, ADMIN);
  await page.setViewportSize({ width: size, height: 640 });
  for (const path of [
    `/orgs/${ORG}`,
    `/orgs/${ORG}/nodes`,
    `/orgs/${ORG}/nodes/seed-web01`,
    `/orgs/${ORG}/clients`,
    `/orgs/${ORG}/cookbooks/nginx`,
    `/orgs/${ORG}/policies/web-app`,
    `/orgs/${ORG}/policies/web-app/revisions/1.0.0`,
    `/orgs/${ORG}/policies/web-app/compare`,
    `/orgs/${ORG}/policy_groups/production`,
    `/orgs/${ORG}/roles/base`,
    `/orgs/${ORG}/environments/compare?from=staging&to=production`,
    `/orgs/${ORG}/nodes/compare?from=seed-web01&to=seed-policy01&all=1`,
    `/orgs/${ORG}/data_bags/secrets`,
    `/orgs/${ORG}/data_bags/secrets/database`,
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading").first()).toBeAttached();
    await page.waitForLoadState("networkidle");
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width, path).toBeLessThanOrEqual(size);
  }
});

test("a row's menu isn't cut off by the table it is in", async ({ page }) => {
  await login(page, ADMIN);
  await page.goto(`/orgs/${ORG}/policies/web-app`);
  await page.getByRole("button", { name: /^More actions for revision/ }).last().click();
  // Playwright's trial click fails if anything covers or clips the item.
  const item = page.getByRole("button", { name: "Delete revision" });
  await expect(item).toBeInViewport({ ratio: 1 });
  await item.click({ trial: true });
});
