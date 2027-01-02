import { expect, test, type Page } from "@playwright/test";
import { ADMIN, MEMBER, ORG, SUPERUSER, alert, login } from "./helpers";
import { scan } from "./axe";

const base = `/orgs/${ORG}`;

async function createNode(page: Page, name: string) {
  await page.goto(`${base}/nodes/new`);
  await page.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: "Create" }).click();
  await expect(page).toHaveURL(/\/nodes(\/|$)/);
}

test("a role says what uses it, and deleting it warns", async ({ page }) => {
  await login(page, ADMIN);
  await page.goto(`${base}/roles/base`);
  await expect(page.getByRole("link", { name: /^\d+ nodes?$/ })).toBeVisible();
  await scan(page);
  await page.getByRole("button", { name: "More actions for base" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("base is still in use");
  await scan(page);
  await dialog.getByRole("link", { name: /^See the/ }).click();
  await expect(page.getByRole("table").getByRole("link", { name: "seed-web01" })).toBeVisible();
});

test("a cookbook lists the environments that pin it", async ({ page }) => {
  await login(page, ADMIN);
  await page.goto(`${base}/cookbooks/nginx`);
  await expect(page.getByRole("row", { name: /staging/ })).toContainText("~> 1.0");
  await scan(page);
});

test("compares environments and nodes", async ({ page }) => {
  await login(page, ADMIN);
  await page.goto(`${base}/environments`);
  await page.getByRole("link", { name: "Compare" }).click();
  await page.getByLabel("From", { exact: true }).selectOption("staging");
  await page.getByLabel("To", { exact: true }).selectOption("production");
  await expect(page.getByRole("row", { name: /nginx/ })).toContainText("Not pinned in production");
  await expect(page.getByRole("row", { name: /web\.log_level/ })).toContainText('"debug"');
  await scan(page);

  await page.goto(`${base}/nodes`);
  const table = page.getByRole("table");
  await table.getByRole("checkbox", { name: "Select seed-web01" }).check();
  await table.getByRole("checkbox", { name: "Select seed-policy01" }).check();
  await page.getByRole("link", { name: "Compare" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Compare nodes" })).toBeVisible();
  await page.getByRole("link", { name: "Show everything" }).click();
  await expect(page.getByRole("link", { name: "Show only what differs" })).toBeVisible();
  await scan(page);
});

test("tags, moves and deletes several nodes", async ({ page }) => {
  await login(page, ADMIN);
  for (const n of ["bulk-a", "bulk-b"]) await createNode(page, n);
  await page.goto(`${base}/nodes?name=bulk-`);
  const all = page.getByRole("checkbox", { name: "Select every node on this page" });
  const dialog = page.getByRole("dialog");

  await all.check();
  await scan(page);
  await page.getByRole("button", { name: "Add tag" }).click();
  await dialog.getByLabel("Tag").fill("canary");
  await dialog.getByRole("button", { name: "Add tag" }).click();
  await expect(page.getByText("Tagged 2 nodes with canary")).toBeVisible();

  await all.check();
  await page.getByRole("button", { name: "Move to environment" }).click();
  await dialog.getByLabel("Environment").selectOption("staging");
  await scan(page);
  await dialog.getByRole("button", { name: "Move 2 nodes" }).click();
  await expect(page.getByText("Moved 2 nodes to staging")).toBeVisible();
  await expect(page.getByRole("row", { name: /bulk-a/ })).toContainText("staging");

  await all.check();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await dialog.getByLabel("Type 2 to confirm").fill("2");
  await scan(page);
  await dialog.getByRole("button", { name: "Delete 2 nodes" }).click();
  await expect(page.getByText("Deleted 2 nodes")).toBeVisible();
  await expect(page.getByText("No nodes match.")).toBeVisible();
});

test("a refused bulk action says which nodes and why", async ({ page, browser }) => {
  // Members may delete nodes by default, so take that away on one of two.
  await login(page, ADMIN);
  for (const n of ["lock-a", "lock-b"]) await createNode(page, n);
  await page.goto(`${base}/permissions/nodes/lock-b`);
  await page.getByRole("button", { name: "Edit delete" }).click();
  await page.getByRole("button", { name: "Remove users from delete" }).click();
  await page.getByRole("button", { name: "Save delete" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved delete.");

  const member = await (await browser.newContext()).newPage();
  await login(member, MEMBER);
  await member.goto(`${base}/nodes?name=lock-`);
  await member.getByRole("checkbox", { name: "Select every node on this page" }).check();
  await member.getByRole("button", { name: "Delete", exact: true }).click();
  const dialog = member.getByRole("dialog");
  await dialog.getByLabel("Type 2 to confirm").fill("2");
  await dialog.getByRole("button", { name: "Delete 2 nodes" }).click();
  await expect(alert(member, "Deleted 1 of 2 nodes")).toContainText(
    "lock-b wasn't deleted: you don't have permission.",
  );
  const table = member.getByRole("table");
  await expect(table.getByRole("link", { name: "lock-b" })).toBeVisible();
  await expect(table.getByRole("link", { name: "lock-a" })).toHaveCount(0);
  await scan(member);
});

test("labels encrypted values and asks before replacing one", async ({ page }) => {
  await login(page, ADMIN);
  await page.goto(`${base}/data_bags/secrets`);
  await expect(page.getByRole("row", { name: /database/ })).toContainText("1 of 2 values");
  await scan(page);
  await page.getByRole("link", { name: "database" }).click();
  await expect(page.getByText("AES-256-GCM, format 3")).toBeVisible();
  await scan(page);
  await page.getByRole("button", { name: "Edit JSON" }).click();
  await page.getByRole("textbox").fill('{"id":"database","host":"db.example.test","password":"oops"}');
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Save a changed encrypted value?" });
  await expect(dialog).toContainText("You changed password, which is encrypted");
  await scan(page);
  await dialog.getByRole("button", { name: "Keep editing" }).click();
  await expect(dialog).toBeHidden();
});

test("a server admin creates an organization; others can't", async ({ page, browser }) => {
  await login(page, SUPERUSER);
  await page.goto("/new-organization");
  await page.getByLabel("Display name").fill("Payments Team");
  await expect(page.getByLabel("Short name")).toHaveValue("payments-team");
  await scan(page);
  await page.getByRole("button", { name: "Create organization" }).click();
  await expect(page.getByRole("heading", { name: "payments-team is ready" })).toBeVisible();
  await expect(page.getByLabel("Private key for payments-team-validator")).toHaveValue(/PRIVATE KEY/);
  // The server doesn't add a superuser to what they create.
  await expect(page.getByText(/didn't add you to payments-team/)).toBeVisible();
  await scan(page);

  const other = await (await browser.newContext()).newPage();
  await login(other, MEMBER);
  await other.goto("/new-organization");
  await expect(other.getByText(/You don't have permission to create organizations/)).toBeVisible();
});
