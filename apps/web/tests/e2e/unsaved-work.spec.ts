// Work that was never saved is on the start page (PG-08.11), and the save status has an icon where its
// words have no room (PG-11.5). The playground's half is in tests/server/playground-unsaved-work.spec.ts.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";

import { staticBuildDiagrams } from "./browser-diagrams";
import { saveAsDialog, saveInBrowser } from "./diagram-files";
import { chooseMenuItem } from "./saving-editor-pages";
import {
  closeTabAndComeBack,
  createUnsavedDiagram,
  discardUnsavedWork,
  drawWithoutSaving,
  openUnsavedWorkAgain,
  savedDiagramList,
  statusBar,
  unsavedWorkList,
} from "./unsaved-work-steps";

// A browser that is new to the app.
test.use({ storageState: { cookies: [], origins: [] } });

test("PG-08.11 work that was never saved is listed after the tab was closed, and opens again", async ({
  page,
}) => {
  await openUnsavedWorkAgain(page, staticBuildDiagrams);
});

test("PG-08.11 Discard asks first and then throws the work away", async ({ page }) => {
  await discardUnsavedWork(page, staticBuildDiagrams);
});

test("PG-08.11 neither an untouched new diagram nor one left with Don't save is listed", async ({
  page,
}) => {
  await createUnsavedDiagram(page, "Untouched", staticBuildDiagrams);
  await page.getByRole("link", { name: "Back to your diagrams" }).click();
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
  await expect(unsavedWorkList(page)).toHaveCount(0);

  await drawWithoutSaving(page, "Unwanted", staticBuildDiagrams);
  await page.getByRole("link", { name: "Back to your diagrams" }).click();
  await page
    .getByRole("dialog", { name: "Save changes before leaving?" })
    .getByRole("button", { name: "Don't save" })
    .click();
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
  await expect(unsavedWorkList(page)).toHaveCount(0);
});

test("PG-08.11 two tabs with the same work lose nothing", async ({ page, context }) => {
  await drawWithoutSaving(page, "Shop orders", staticBuildDiagrams);

  const secondTab = await context.newPage();
  await secondTab.goto(staticBuildDiagrams.listAddress);
  await unsavedWorkList(secondTab).getByRole("link", { name: "Shop orders" }).click();
  const banner = secondTab.getByTestId("read-only-banner");
  await expect(banner).toContainText("open in another tab");

  // What the first tab draws meanwhile comes along.
  await chooseMenuItem(page, "Edit", /^Add table/);
  await expect(statusBar(page)).toContainText("2 tables");
  // The draft is written about a second after the last change.
  await page.waitForTimeout(1_500);
  await banner.getByRole("button", { name: "Edit here" }).click();
  await expect(banner).toBeHidden();
  await expect(statusBar(secondTab)).toContainText("2 tables");
  await expect(page.getByTestId("read-only-banner")).toBeVisible();
});

test("PG-08.11 a start page that is shown again has what another tab saved", async ({
  page,
  context,
}) => {
  await drawWithoutSaving(page, "Shop orders", staticBuildDiagrams);
  const startPage = await context.newPage();
  await startPage.goto(staticBuildDiagrams.listAddress);
  await expect(unsavedWorkList(startPage).getByRole("listitem")).toHaveCount(1);

  await saveInBrowser(page);
  await startPage.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(savedDiagramList(startPage).getByRole("heading")).toHaveText(["Shop orders"]);
  await expect(unsavedWorkList(startPage)).toHaveCount(0);
});

test("PG-08.11 the list fits a phone and axe finds no violations in light and dark", async ({
  page,
}) => {
  await drawWithoutSaving(page, "Shop orders", staticBuildDiagrams);
  const startPage = await closeTabAndComeBack(page, staticBuildDiagrams);
  await startPage.setViewportSize({ width: 360, height: 740 });
  await expect(unsavedWorkList(startPage)).toBeVisible();
  expect(await startPage.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    360,
  );
  for (const colorScheme of ["light", "dark"] as const) {
    await startPage.emulateMedia({ colorScheme });
    const results = await new AxeBuilder({ page: startPage }).analyze();
    expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
  }
});

test("PG-11.5 in a narrow window an icon has the save status, and a click on it saves", async ({
  page,
}) => {
  await createUnsavedDiagram(page, "Shop orders", staticBuildDiagrams);
  const mark = page.getByTestId("saved-state-mark");
  await expect(mark).toBeHidden();
  for (const width of [1000, 360]) {
    await page.setViewportSize({ width, height: 740 });
    await expect(page.getByTestId("saved-state")).toBeHidden();
    await expect(mark).toBeInViewport({ ratio: 1 });
    await expect(mark).toHaveAccessibleName("not saved yet");
  }

  await mark.click();
  await expect(saveAsDialog(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(saveAsDialog(page)).toBeHidden();
  await saveInBrowser(page);
  await expect(mark).toHaveAccessibleName("saved now · in this browser");
});

test("PG-11.5 the design preview has the same icon", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(`${basePath}/d/online-shop`);
  const mark = page.getByTestId("saved-state-mark");
  await expect(mark).toBeInViewport({ ratio: 1 });
  await expect(mark).toHaveAccessibleName("not saved yet");
});
