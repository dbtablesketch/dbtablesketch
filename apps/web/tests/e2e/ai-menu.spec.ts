// The AI button of the top bar (AI-10.8) on both canvases: what its menu has, both ways on, the
// keyboard, axe, and that it leaves the bar whole in narrow windows.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { openSample, sides } from "./canvas-behavior-pages";
import { expectTakenText, takeToAiDialog } from "./take-to-ai-pages";

const aiButton = (page: Page) =>
  page.getByRole("banner").getByRole("button", { name: "AI", exact: true });
const aiItems = (page: Page) => page.getByRole("menu").getByRole("menuitem");

for (const side of sides) {
  test(`AI-10.8 the AI button's menu opens Take to your AI (${side})`, async ({ page }) => {
    await openSample(page, side);
    await aiButton(page).click();
    await expect(aiItems(page)).toHaveCount(2);
    await expect(aiItems(page).first()).toContainText(/^Take to your AI/);
    await expect(aiItems(page).first()).toContainText(/Alt\+K|⌥K/);
    await expect(aiItems(page).last()).toContainText(/^AI prompts/);

    await aiItems(page).first().click();
    await expectTakenText(page);
  });

  test(`AI-10.8 AI prompts opens in a new tab and the diagram stays (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);
    const address = page.url();
    await aiButton(page).click();
    const [promptsPage] = await Promise.all([
      page.waitForEvent("popup"),
      aiItems(page).last().click(),
    ]);
    await expect(promptsPage).toHaveURL(/\/tools\/ai-prompts$/);
    await expect(promptsPage.getByRole("heading", { level: 1, name: "AI prompts" })).toBeVisible();
    expect(page.url()).toBe(address);
  });

  test(`AI-10.8 the menu works by keyboard (${side})`, async ({ page }) => {
    await openSample(page, side);
    await aiButton(page).focus();
    await page.keyboard.press("Enter");
    await expect(aiItems(page).first()).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(aiButton(page)).toBeFocused();

    await page.keyboard.press("Enter");
    await expect(aiItems(page).first()).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(takeToAiDialog(page)).toBeVisible();
  });

  for (const colorScheme of ["light", "dark"] as const) {
    test(`AI-10.8 axe finds nothing on the button and its menu, ${colorScheme} (${side})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await openSample(page, side);
      const closed = await new AxeBuilder({ page }).include("header").analyze();
      expect(closed.violations).toEqual([]);
      await aiButton(page).click();
      await expect(aiItems(page).first()).toBeVisible();
      const open = await new AxeBuilder({ page }).include('[role="menu"]').analyze();
      expect(open.violations).toEqual([]);
    });
  }

  test(`AI-10.8 the bar fits from a phone's width up (${side})`, async ({ page }) => {
    await openSample(page, side);
    for (const width of [1280, 1024, 768, 640, 360]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(aiButton(page)).toBeVisible({ visible: width >= 640 });
      const barEnd = await page
        .getByRole("banner")
        .evaluate((bar) => bar.scrollWidth - bar.clientWidth);
      expect(barEnd, `at ${width} pixels`).toBeLessThanOrEqual(0);
    }
  });
}
