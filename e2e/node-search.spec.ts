import { expect, test } from "@playwright/test";
import { ADMIN, ORG, login } from "./helpers";
import { scan } from "./axe";

test("finds nodes by filter and by query, and exports them", async ({ page }) => {
  await login(page, ADMIN);
  await page.goto(`/orgs/${ORG}/nodes`);
  await page.getByRole("button", { name: "+ Add filter" }).click();
  await scan(page);
  await page.getByRole("button", { name: "Policy group", exact: true }).click();
  await page.getByLabel("Policy group", { exact: true }).fill("production");
  await page.keyboard.press("Enter");
  const table = page.getByRole("table");
  await expect(table.getByRole("link", { name: "seed-policy01" })).toBeVisible();
  await expect(table.getByRole("link", { name: "seed-web01" })).toHaveCount(0);

  // The URL is the whole search.
  await page.reload();
  await expect(page.getByRole("button", { name: "Remove Policy group production" })).toBeVisible();

  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Export CSV" }).click();
  expect((await download).suggestedFilename()).toBe("nodes.csv");

  await page.getByRole("button", { name: "Query" }).click();
  const box = page.getByRole("searchbox", { name: "Search query" });
  await expect(box).toHaveValue("policy_group:production");

  // The real server rejects this one; the last results stay.
  await box.fill("policy_group:production AND (");
  await box.press("Enter");
  await expect(page.getByText("Your last results are still below.")).toBeVisible();
  await expect(table.getByRole("link", { name: "seed-policy01" })).toBeVisible();
  await scan(page);

  // By part of a name, which relies on leading wildcards.
  await page.goto(`/orgs/${ORG}/nodes?name=web0`);
  await expect(table.getByRole("link", { name: "seed-web01" })).toBeVisible();
  await expect(table.getByRole("link", { name: "seed-policy01" })).toHaveCount(0);
});
