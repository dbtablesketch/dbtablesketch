// What goes on working on a locked diagram of the static build (DM-12.3): search, docs, compare, export
// in every format, Tag a version, Make a copy, which is not locked, and Take to your AI without the
// part for an answer.
import { expect, test, type Page } from "@playwright/test";

import { appOrigin } from "../../playwright.config";
import { readSavedDocumentText } from "./browser-storage";
import { openSample } from "./canvas-behavior-pages";
import { chooseFileMenuItem, dropFile, saveInBrowser, shopSqlText } from "./diagram-files";
import {
  diagramIsLocked,
  lockDiagram,
  lockedAndNamed,
  lockMark,
  unlockButton,
} from "./diagram-lock-pages";
import { onlineShopDiagram } from "./docs-pages";
import { downloadFormats, formatParts } from "./export-every-format-pages";
import { autosaveOffStorageState } from "./first-visit-answered";
import { answerField, copyTaken, openTakeToAi } from "./take-to-ai-pages";
import { compareWithCurrent, exitCompare } from "./version-compare-pages";
import {
  askToRestoreVersion,
  confirmRestore,
  historyTab,
  openHistoryTab,
  readStoredVersions,
  tagButton,
  tagCurrentFirst,
  tagVersion,
  versionRow,
} from "./version-pages";

test.use({
  viewport: { width: 1600, height: 1000 },
  storageState: autosaveOffStorageState(appOrigin),
});

/** The online shop, saved in this browser and locked. */
async function openLockedShop(page: Page): Promise<void> {
  await openSample(page, "real");
  await saveInBrowser(page);
  await lockDiagram(page);
  await expect(unlockButton(page)).toBeVisible();
}

test("DM-12.3 search and docs work on a locked diagram", async ({ page }) => {
  await openLockedShop(page);
  const tableInList = (tableId: string) => page.locator(`[data-table-item="${tableId}"]`);
  await page.getByRole("searchbox", { name: "Search tables" }).fill("orders");
  await expect(tableInList("orders")).toBeVisible();
  await expect(tableInList("users")).toHaveCount(0);

  await page.getByRole("banner").getByRole("link", { name: "Docs", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: onlineShopDiagram.name })).toBeVisible();
});

for (const { labels, formats } of formatParts()) {
  test(`DM-12.3 a locked diagram is exported as ${labels}`, async ({ page }) => {
    await openLockedShop(page);
    await downloadFormats(page, formats);
  });
}

test("DM-12.3 DM-12.4 a locked diagram is tagged and compared, and its version comes back unlocked", async ({
  page,
}) => {
  await openLockedShop(page);
  await tagVersion(page, "Final");
  const [version] = await readStoredVersions(page);
  expect(lockedAndNamed(version?.documentText ?? null).isLocked).toBe(true);

  await openHistoryTab(page);
  await expect(historyTab(page).locator("[data-history-read-only]")).toHaveText(diagramIsLocked);
  await expect(tagButton(page)).toBeEnabled();
  await versionRow(page, "Final").press("Shift+F10");
  for (const name of ["Restore", "Delete version"]) {
    await expect(page.getByRole("menuitem", { name })).toHaveAttribute("aria-disabled", "true");
  }
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await compareWithCurrent(page, "Final");
  await exitCompare(page).click();

  await unlockButton(page).click();
  await expect(lockMark(page)).toHaveCount(0);
  await askToRestoreVersion(page, "Final");
  await tagCurrentFirst(page).uncheck();
  await confirmRestore(page, "Final").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(lockMark(page)).toHaveCount(0);
  await expect
    .poll(async () => lockedAndNamed(await readSavedDocumentText(page, onlineShopDiagram.id)))
    .toMatchObject({ isLocked: false });
});

test("DM-12.3 the copy of a locked diagram is not locked", async ({ page }) => {
  await openLockedShop(page);
  await chooseFileMenuItem(page, "Make a copy");
  await page
    .getByRole("dialog", { name: "Make a copy" })
    .getByRole("button", { name: "Make a copy" })
    .click();
  await expect(page.getByTestId("editor-title")).toHaveText(`Copy of ${onlineShopDiagram.name}`);
  await expect(page.locator("[data-table-node]").first()).toBeVisible();
  await expect(lockMark(page)).toHaveCount(0);
  const original = await readSavedDocumentText(page, onlineShopDiagram.id);
  expect(lockedAndNamed(original).isLocked).toBe(true);
});

test("DM-12.3 DM-12.7 Take to your AI gives its text, without the part for an answer", async ({
  page,
}) => {
  await openLockedShop(page);
  await openTakeToAi(page);
  await expect(copyTaken(page)).toBeEnabled();
  await expect(answerField(page)).toHaveCount(0);
});

test("DM-12.3 a file dropped on a locked diagram is refused with the reason", async ({ page }) => {
  await openLockedShop(page);
  await dropFile(page, { name: "shop.sql", text: shopSqlText });
  await expect(page.getByText(diagramIsLocked, { exact: true })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
