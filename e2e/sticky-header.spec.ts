import { expect, test, type Page } from "@playwright/test";
import { ADMIN, ORG, login } from "./helpers";

const headerBottom = (page: Page) =>
  page.locator("header").evaluate((e) => e.getBoundingClientRect().bottom);

// WCAG 2.4.11: the sticky header must not cover what the browser scrolls to.
test("the sticky header doesn't cover focused controls", async ({ page }) => {
  await login(page, ADMIN);
  await page.setViewportSize({ width: 1280, height: 300 });

  // Back up through a page several screens tall.
  await page.goto(`/orgs/${ORG}/permissions`);
  const links = page.locator("#main-content").getByRole("link");
  await links.last().focus();
  const bottom = await headerBottom(page);
  for (let i = (await links.count()) - 1; i > 0; i--) {
    await page.keyboard.press("Shift+Tab");
    const { top, name } = await page.evaluate(() => ({
      top: document.activeElement!.getBoundingClientRect().top,
      name: document.activeElement!.textContent,
    }));
    expect(top, `${name}`).toBeGreaterThanOrEqual(bottom);
  }
});
