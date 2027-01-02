// Locking a diagram and making a tab read-only with the keyboard and a screen reader (DM-12.3, DM-12.9):
// both menu items, both marks, where the focus goes when a mark goes away, and what is read out.
import { expect, test, type Locator, type Page } from "@playwright/test";

import { appOrigin } from "../../playwright.config";
import { pressTab } from "./browser-abilities";
import { openBlogFromTheList, saveInBrowser, withoutFileSystemAccess } from "./diagram-files";
import {
  endReadOnlyButton,
  lockMark,
  readOnlyItem,
  readOnlyMark,
  topBar,
  unlockButton,
  viewMenuButton,
} from "./diagram-lock-pages";
import { autosaveOffStorageState } from "./first-visit-answered";
import { fileMenuButton } from "./saving-editor-pages";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";

test.use({
  viewport: { width: 1600, height: 1000 },
  storageState: autosaveOffStorageState(appOrigin),
});

/** What the editor says to screen readers. */
const announcement = (page: Page) => page.locator("p.sr-only[aria-live=polite]");

test.beforeEach(async ({ page }) => {
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page);
  await saveInBrowser(page);
});

/** Goes through the top bar with Tab, from its first link, until the button has the focus. */
async function tabTo(page: Page, button: Locator): Promise<void> {
  await topBar(page).getByRole("link").first().focus();
  for (let stepCount = 0; stepCount < 20; stepCount += 1) {
    await pressTab(page);
    if (await button.evaluate((element) => element === document.activeElement)) {
      return;
    }
  }
  await expect(button).toBeFocused();
}

/** View > Read-only with the keyboard alone. */
async function switchReadOnlyByKeys(page: Page): Promise<void> {
  await viewMenuButton(page).press("Enter");
  await readOnlyItem(page).press("Enter");
  await expect(readOnlyItem(page)).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
}

test("DM-12.3 the keyboard locks and unlocks, and both are read out", async ({ page }) => {
  await fileMenuButton(page).press("Enter");
  await page.getByRole("menuitem", { name: /^Lock diagram/ }).press("Enter");
  await expect(announcement(page)).toHaveText("Diagram locked");
  await expect(unlockButton(page)).toHaveAccessibleDescription(
    "This diagram is locked. Click to unlock it.",
  );

  await tabTo(page, unlockButton(page));
  await page.keyboard.press("Enter");
  await expect(lockMark(page)).toHaveCount(0);
  await expect(topBar(page)).toBeFocused();
  await expect(announcement(page)).toHaveText("Diagram unlocked");
});

test("DM-12.9 the keyboard makes the tab read-only and ends it, and both are read out", async ({
  page,
}) => {
  await switchReadOnlyByKeys(page);
  await expect(announcement(page)).toHaveText("This tab is read-only.");
  await expect(endReadOnlyButton(page)).toHaveAccessibleDescription(
    "Only this tab is read-only. Click to edit again.",
  );

  await tabTo(page, endReadOnlyButton(page));
  await page.keyboard.press("Space");
  await expect(readOnlyMark(page)).toHaveCount(0);
  await expect(topBar(page)).toBeFocused();
  await expect(announcement(page)).toHaveText("This tab is not read-only any more.");
});

test("DM-12.9 the command palette makes the tab read-only", async ({ page }) => {
  await page.keyboard.press("ControlOrMeta+k");
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await palette.getByRole("combobox").fill("read-only");
  await palette.getByRole("option", { name: "Read-only", exact: true }).click();
  await expect(palette).toHaveCount(0);
  await expect(readOnlyMark(page)).toBeVisible();
});

test("DM-12.3 DM-12.9 with both marks, each ends from the keyboard, and axe finds nothing", async ({
  page,
}) => {
  await switchReadOnlyByKeys(page);
  await fileMenuButton(page).press("Enter");
  await page.getByRole("menuitem", { name: /^Lock diagram/ }).press("Enter");
  await expect(unlockButton(page)).toBeVisible();
  await expectNoAxeViolationsInBothThemes(page, "a locked diagram in a read-only tab");
  await viewMenuButton(page).press("Enter");
  await expect(readOnlyItem(page)).toBeChecked();
  await expectNoAxeViolationsInBothThemes(page, "the View menu of a read-only tab", true);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);

  await tabTo(page, unlockButton(page));
  await page.keyboard.press("Enter");
  await expect(lockMark(page)).toHaveCount(0);
  await expect(readOnlyMark(page)).toBeVisible();
  await expect(topBar(page)).toBeFocused();
  await tabTo(page, endReadOnlyButton(page));
  await page.keyboard.press("Enter");
  await expect(readOnlyMark(page)).toHaveCount(0);
});
