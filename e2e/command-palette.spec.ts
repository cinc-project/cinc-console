import { expect, test } from "@playwright/test";
import { ADMIN, ORG, login } from "./helpers";
import { scan } from "./axe";

test("the command palette keeps focus and shows the active option", async ({ page }) => {
  // Short enough that the list has to scroll.
  await page.setViewportSize({ width: 1280, height: 400 });
  await login(page, ADMIN);
  await page.goto(`/orgs/${ORG}/nodes`);
  await page.getByRole("button", { name: /command palette/ }).click();
  const input = page.getByRole("combobox", { name: "Search commands" });

  await page.keyboard.press("Tab");
  await expect(input).toBeFocused();

  await page.keyboard.press("ArrowUp"); // wraps to the last option
  const active = page.getByRole("listbox").getByRole("option", { selected: true });
  await expect(active).toBeInViewport({ ratio: 1 });

  await input.fill("no such thing");
  await expect(page.getByRole("status").filter({ hasText: "No matches." })).toBeVisible();
  await scan(page);
});
