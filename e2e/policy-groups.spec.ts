import { expect, test } from "@playwright/test";
import { ADMIN, ORG, login } from "./helpers";
import { scan } from "./axe";

// Seeded by e2e/fixtures/state: web-app 1.0.0 pinned in production (where
// seed-policy01 runs) and web-app 2.0.0 pinned in staging.
test("an admin sees which revision is live where, then unpins and deletes", async ({
  page,
}) => {
  await login(page, ADMIN);

  await page.goto(`/orgs/${ORG}/policy_groups`);
  const prod = page.getByRole("row", { name: /production/ });
  await expect(prod.getByRole("link", { name: "web-app revision 1.0.0" })).toBeVisible();
  await scan(page);

  // Group detail: its pin and the node running it.
  await prod.getByRole("link", { name: "production" }).click();
  await expect(page.getByRole("heading", { name: "production" })).toBeVisible();
  await expect(page.getByRole("link", { name: "seed-policy01" })).toBeVisible();
  await expect(page.locator("#main-content").getByRole("link", { name: "Permissions" })).toHaveAttribute(
    "href",
    `/orgs/${ORG}/permissions/policy_groups/production`,
  );

  // The pinned revision's own page, then the policy with every revision.
  await page.locator("#main-content").getByRole("link", { name: "1.0.0", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/orgs/${ORG}/policies/web-app/revisions/1\\.0\\.0$`));
  await expect(page.getByRole("button", { name: "Promote" })).toBeVisible();
  await scan(page);
  await page.goto(`/orgs/${ORG}/policies/web-app`);
  const newer = page.getByRole("table").getByRole("row", { name: /2\.0\.0/ });
  await expect(newer.getByRole("link", { name: "staging" })).toBeVisible();
  await scan(page);

  // What differs between the two groups.
  await page.goto(`/orgs/${ORG}/policies/web-app/compare?from=group:production&to=group:staging`);
  await expect(page.getByText("1 changed, 0 unchanged")).toBeVisible();
  await scan(page);
  await page.getByLabel("To").selectOption("revision:1.0.0");
  await expect(page).toHaveURL(/\/policies\/web-app\/compare\?from=group%3Aproduction&to=revision%3A1\.0\.0$/);

  // Promote staging's revision to production, and back again.
  for (const [revision, was] of [
    ["2.0.0", "1.0.0"],
    ["1.0.0", "2.0.0"],
  ]) {
    await page.goto(`/orgs/${ORG}/policies/web-app`);
    await page.getByRole("button", { name: `Promote revision ${revision}` }).click();
    const dialog = page.getByRole("dialog", { name: "Promote web-app" });
    await dialog.getByLabel("Policy group").selectOption("production");
    await expect(dialog.getByText("1 cookbook version change", { exact: false })).toBeVisible();
    await expect(dialog.getByText(was).first()).toBeVisible();
    await scan(page);
    await dialog.getByRole("button", { name: "Promote to production" }).click();
    await expect(dialog).toBeHidden();
    await expect(
      page
        .getByRole("table")
        .getByRole("row", { name: new RegExp(revision.replaceAll(".", "\\.")) })
        .getByRole("link", { name: "production" }),
    ).toBeVisible();
    // Once every group pins it, there's nowhere left to promote it.
    await expect(page.getByRole("button", { name: `Promote revision ${revision}` })).toHaveCount(
      revision === "2.0.0" ? 0 : 1,
    );
  }

  // Unpin web-app from staging, then delete the (now empty) group.
  await page.goto(`/orgs/${ORG}/policy_groups/staging`);
  await page.getByRole("button", { name: "Remove web-app from staging" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove from group" }).click();
  await expect(page.getByText("No policies are pinned in this group.", { exact: false })).toBeVisible();

  await page.getByRole("button", { name: /^More actions for/ }).first().click();
  await page.getByRole("button", { name: "Delete group" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete group" }).click();
  await expect(page).toHaveURL(new RegExp(`/orgs/${ORG}/policy_groups$`));
  await expect(page.getByRole("link", { name: "staging", exact: true })).toHaveCount(0);
  // The policy and its revisions are kept.
  await page.goto(`/orgs/${ORG}/policies/web-app`);
  await expect(page.getByText("2 revisions")).toBeVisible();
});
