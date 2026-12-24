import { expect, test } from "@playwright/test";
import { ADMIN, ORG, login } from "./helpers";
import { scan } from "./axe";

test("switches organization by keyboard", async ({ page }) => {
  await login(page, ADMIN);
  await page.goto(`/orgs/${ORG}/nodes`);
  await page.getByRole("button", { name: /^Organization:/ }).press("Enter");
  const list = page.getByRole("list", { name: "Organizations" });
  await expect(list).toBeVisible();
  await scan(page);
  await list.locator('a[href="/orgs/beta"]').press("Enter");
  await expect(page).toHaveURL(/\/orgs\/beta$/);
  await expect(list).toBeHidden();
});
