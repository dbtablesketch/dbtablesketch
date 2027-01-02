// Undo while others edit the same diagram (RT-05.1, RT-05.6), and Restore on a live diagram, against
// the real binary: undo takes back one's own last step only, and everybody sees it.
import type { Page } from "@playwright/test";

import { card, clickHeader, tableCount } from "../e2e/canvas-behavior-pages";
import {
  askToRestoreVersion,
  confirmRestore,
  openHistoryTab,
  tagCurrentFirst,
  tagVersion,
} from "../e2e/version-pages";
import { shareShopWithMember } from "./access-steps";
import {
  openOnlineShop,
  openOnlineShopFromServer,
  renameDiagram,
  storedDocument,
} from "./diagram-steps";
import { openShopForAdmin, recordWholeSaves } from "./live-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const title = (page: Page) => page.getByTestId("editor-title");

async function openEditMenu(page: Page): Promise<void> {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "Edit" })
    .click();
}

/** What Edit > Undo says and whether it can be chosen; the menu is closed again. */
async function undoItem(page: Page): Promise<{ text: string; isDisabled: boolean }> {
  await openEditMenu(page);
  const item = page.getByRole("menuitem", { name: /^Undo/ });
  const text = await item.innerText();
  const isDisabled = (await item.getAttribute("aria-disabled")) === "true";
  await page.keyboard.press("Escape");
  await expect(item).toHaveCount(0);
  return { text, isDisabled };
}

async function deleteTable(page: Page, tableId: string): Promise<void> {
  await clickHeader(page, tableId);
  await page.keyboard.press("Delete");
  await expect(card(page, tableId)).toHaveCount(0);
}

async function storedTableCount(page: Page): Promise<number> {
  return (await storedDocument(page)).document.schema.tables.length;
}

test("RT-05.1 undo takes back one's own last step, whatever others did after it", async ({
  page,
  request,
  browser,
  server,
}) => {
  await shareShopWithMember(page, request, "edit");
  await openOnlineShop(page);
  const adminPage = await openShopForAdmin(browser, server.origin);

  // Only the other person did something.
  await deleteTable(adminPage, "categories");
  await expect(tableCount(page)).toContainText(/(^|\D)16 tables/);
  expect((await undoItem(page)).isDisabled).toBe(true);

  await deleteTable(page, "users");
  await expect(tableCount(adminPage)).toContainText(/(^|\D)15 tables/);
  await renameDiagram(adminPage, "Corner shop");
  await expect(title(page)).toHaveText("Corner shop");
  const item = await undoItem(page);
  expect(item.isDisabled).toBe(false);
  expect(item.text).toContain("users");

  await page.keyboard.press("ControlOrMeta+z");
  await expect(card(page, "users")).toBeVisible();
  await expect(tableCount(adminPage)).toContainText(/(^|\D)16 tables/);
  await expect(title(page)).toHaveText("Corner shop");
  await expect(card(page, "categories")).toHaveCount(0);
  expect((await undoItem(page)).isDisabled).toBe(true);
  await expect.poll(() => storedTableCount(page)).toBe(16);
  expect((await storedDocument(page)).document.name).toBe("Corner shop");
  await adminPage.context().close();
});

test("RT-05.6 the history ends with the tab", async ({ page }) => {
  await openOnlineShopFromServer(page);
  await renameDiagram(page, "Corner shop");
  expect((await undoItem(page)).isDisabled).toBe(false);
  await expect.poll(async () => (await storedDocument(page)).document.name).toBe("Corner shop");
  await page.reload();
  await expect(title(page)).toHaveText("Corner shop");
  expect((await undoItem(page)).isDisabled).toBe(true);
});

/** Restores the version without tagging the open diagram first; with others here that is always done. */
async function restore(page: Page, versionName: string, isAlone = true): Promise<void> {
  await askToRestoreVersion(page, versionName);
  if (isAlone) {
    await tagCurrentFirst(page).uncheck();
  }
  await confirmRestore(page, versionName).click();
}

test("RT-07.1 a restore on a live diagram is stored as one change, and one undo takes it back", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  await tagVersion(page, "First draft");
  await openHistoryTab(page);
  await deleteTable(page, "users");
  await renameDiagram(page, "Corner shop");
  const wholeSaves = recordWholeSaves(page);

  await restore(page, "First draft");
  await expect(title(page)).toHaveText("Online shop");
  await expect(tableCount(page)).toContainText(/(^|\D)17 tables/);
  await expect.poll(() => storedTableCount(page)).toBe(17);

  await page.keyboard.press("ControlOrMeta+z");
  await expect(title(page)).toHaveText("Corner shop");
  await expect(tableCount(page)).toContainText(/(^|\D)16 tables/);
  await expect.poll(() => storedTableCount(page)).toBe(16);
  expect((await storedDocument(page)).document.name).toBe("Corner shop");
  expect(wholeSaves).toEqual([]);
});

test("RT-01.8 a restore by somebody else keeps pan, zoom and what is left of the selection", async ({
  page,
  request,
  browser,
  server,
}) => {
  await shareShopWithMember(page, request, "edit");
  await openOnlineShop(page);
  const adminPage = await openShopForAdmin(browser, server.origin);
  await tagVersion(adminPage, "First draft");
  await openHistoryTab(adminPage);
  await deleteTable(adminPage, "categories");
  await expect(tableCount(page)).toContainText(/(^|\D)16 tables/);
  await clickHeader(page, "users");
  await clickHeader(page, "orders", ["Shift"]);
  await page.getByRole("tab", { name: "Inspector" }).click();
  const selected = page.getByRole("region", { name: "Selected tables" });
  await expect(selected).toContainText("orders");
  const view = page.locator(".svelte-flow__viewport").first();
  const viewBefore = await view.getAttribute("style");

  await restore(adminPage, "First draft", false);
  await expect(tableCount(page)).toContainText(/(^|\D)17 tables/);
  await expect(selected).toContainText("users");
  await expect(selected).toContainText("orders");
  expect(await view.getAttribute("style")).toBe(viewBefore);
  expect((await undoItem(page)).isDisabled).toBe(true);

  await adminPage.keyboard.press("ControlOrMeta+z");
  await expect(tableCount(adminPage)).toContainText(/(^|\D)16 tables/);
  await expect(tableCount(page)).toContainText(/(^|\D)16 tables/);
  await expect.poll(() => storedTableCount(page)).toBe(16);
  await adminPage.context().close();
});
