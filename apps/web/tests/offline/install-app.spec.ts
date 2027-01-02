// Help > Install app (PG-18.6), with a made-up offer of the browser: no test can install an app.
import type { Page } from "@playwright/test";

import { openBlogFromTheList, withoutFileSystemAccess } from "../e2e/diagram-files";
import {
  expectHelpEntriesInOrder,
  installEntry,
  offerToInstall,
  openHelpMenu,
  promptCount,
  searchInPalette,
} from "../e2e/install-app-steps";
import { expect, test } from "./offline-app-test";
import { offlineAppDiagrams } from "./offline-app-steps";

async function openBlog(page: Page): Promise<void> {
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page, offlineAppDiagrams);
}

test("PG-18.6 Help > Install app opens the browser's question, once for each offer", async ({
  page,
}) => {
  await openBlog(page);
  await openHelpMenu(page);
  await expect(page.getByRole("menuitem", { name: "About DBTableSketch" })).toBeVisible();
  await expect(installEntry(page)).toHaveCount(0);
  await page.keyboard.press("Escape");

  // The browser shows nothing of its own, and the app asks nobody by itself.
  expect(await offerToInstall(page)).toEqual({ isOwnBarPrevented: true });
  await openHelpMenu(page);
  await expect(installEntry(page)).toBeVisible();
  await expectHelpEntriesInOrder(page);
  expect(await promptCount(page)).toBe(0);
  await installEntry(page).click();
  await expect.poll(() => promptCount(page)).toBe(1);

  await openHelpMenu(page);
  await expect(installEntry(page)).toHaveCount(0);
  await page.keyboard.press("Escape");
  // After a refusal the browser may offer it again.
  await offerToInstall(page);
  await openHelpMenu(page);
  await expect(installEntry(page)).toBeVisible();
});

test("PG-18.6 the command palette has the entry while the browser offers it", async ({ page }) => {
  await openBlog(page);
  const option = page.getByRole("option", { name: "Install app", exact: true });
  await searchInPalette(page, "Install app");
  await expect(option).toHaveCount(0);
  await page.keyboard.press("Escape");
  // While the palette closes, the next search would be typed into the one that goes.
  await expect(page.getByRole("dialog", { name: "Command palette" })).toHaveCount(0);

  await offerToInstall(page);
  await searchInPalette(page, "Install app");
  await option.click();
  await expect.poll(() => promptCount(page)).toBe(1);
});

test("PG-18.6 an offer that came on the start page is still there in the editor, and goes once installed", async ({
  page,
}) => {
  await page.goto(offlineAppDiagrams.listAddress);
  await expect(page.getByRole("button", { name: "New diagram" }).first()).toBeVisible();
  await offerToInstall(page);
  await page.getByRole("button", { name: "New diagram" }).first().click();
  const dialog = page.getByRole("dialog", { name: "New diagram" });
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(page.getByTestId("editor-title")).toBeVisible();
  await openHelpMenu(page);
  await expect(installEntry(page)).toBeVisible();

  await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
  await expect(installEntry(page)).toHaveCount(0);
});

test("PG-18.6 the installed app's window has no entry", async ({ page }) => {
  await page.addInitScript(() => {
    const matchMedia = window.matchMedia.bind(window);
    window.matchMedia = (query) =>
      query === "(display-mode: standalone)" ? matchMedia("all") : matchMedia(query);
  });
  await openBlog(page);
  await offerToInstall(page);
  await openHelpMenu(page);
  await expect(page.getByRole("menuitem", { name: "About DBTableSketch" })).toBeVisible();
  await expect(installEntry(page)).toHaveCount(0);
});
