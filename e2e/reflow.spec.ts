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

test("rollout, search and cookbook pages reflow at 320px", async ({ page }) => {
  await login(page, ADMIN);
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of [
    `/orgs/${ORG}`,
    `/orgs/${ORG}/nodes`,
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
    expect(width, path).toBeLessThanOrEqual(320);
  }
});
