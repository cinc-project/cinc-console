import { expect, test } from "@playwright/test";
import { ADMIN, ORG, login } from "./helpers";

// WCAG 2.4.2: each page's title says what it is and which org it's in.
test("pages have their own titles", async ({ page }) => {
  await page.goto("/login");
  await expect(page).toHaveTitle("Sign in · cinc console");
  await login(page, ADMIN);

  const titles: Array<[string, string]> = [
    ["/orgs", "Organizations"],
    ["/profile", "Your profile"],
    [`/orgs/${ORG}`, `Dashboard · ${ORG}`],
    [`/orgs/${ORG}/nodes`, `Nodes · ${ORG}`],
    [`/orgs/${ORG}/nodes/seed-web01`, `seed-web01 · Nodes · ${ORG}`],
    [`/orgs/${ORG}/nodes/seed-web01/hardware`, `Hardware · seed-web01 · ${ORG}`],
    [`/orgs/${ORG}/nodes/compare`, `Compare nodes · ${ORG}`],
    [`/orgs/${ORG}/environments/compare`, `Compare environments · ${ORG}`],
    ["/new-organization", "New organization"],
    ["/no-such-page", "Page not found"],
  ];
  for (const [path, title] of titles) {
    await page.goto(path);
    await expect(page).toHaveTitle(`${title} · cinc console`);
  }
});

test("the org list has a page heading", async ({ page }) => {
  await login(page, ADMIN);
  await page.goto("/orgs");
  await expect(page.getByRole("heading", { level: 1, name: "Organizations" })).toBeVisible();
});
