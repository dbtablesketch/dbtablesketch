// Help > Take the tour and the command palette (NV-10.2) open the tour in a new tab, on both editors, and
// the diagram that is open stays as it was: its tables where they are, what is not saved, the undo steps
// and the selection.
import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import {
  clickHeader,
  openSample,
  selectedTables,
  sides,
  waitForMenuFocus,
} from "./canvas-behavior-pages";
import { expectTourPage } from "./guided-tour-pages";
import { chooseMenuItem, fileMenuButton, saveStatus } from "./saving-editor-pages";

const tourItem = /^Take the tour/;

/** The open diagram as File > Export writes it, with everything in it. */
async function exportedDocument(page: Page): Promise<string> {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "File" })
    .click();
  await page.getByRole("menuitem", { name: "Export", exact: true }).click();
  await page.getByRole("menuitem", { name: "JSON", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Export" });
  const downloading = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download" }).click();
  const text = readFileSync(await (await downloading).path(), "utf8");
  await expect(dialog).toHaveCount(0);
  return text;
}

/** What of the editor a new tab could change, beside the document. */
async function editorNow(page: Page) {
  const editMenu = page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "Edit" });
  await editMenu.click();
  const undoLabel = await page.getByRole("menuitem", { name: /^Undo/ }).textContent();
  const redoLabel = await page.getByRole("menuitem", { name: /^Redo/ }).textContent();
  await waitForMenuFocus(page.getByRole("menu"));
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  return {
    address: page.url(),
    saved: (await saveStatus(page).count()) > 0 ? await saveStatus(page).textContent() : null,
    selection: await selectedTables(page).textContent(),
    undoLabel,
    redoLabel,
  };
}

async function expectTourInNewTab(page: Page, open: () => Promise<void>): Promise<void> {
  const opening = page.context().waitForEvent("page");
  await open();
  const tourPage = await opening;
  await expect(tourPage).toHaveURL(`${basePath}/tour`);
  await expectTourPage(tourPage);
  expect(await tourPage.evaluate(() => window.opener === null)).toBe(true);
  await tourPage.close();
  // The editor's tab is the one in front again, which a Mac takes a moment for.
  await page.bringToFront();
}

for (const side of sides) {
  test(`NV-10.2 Help > Take the tour and the command palette open it in a new tab, and the open diagram stays as it was (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);
    // Autosave off (PG-17.2), so what is not saved stays so for as long as the tour is open.
    await fileMenuButton(page).click();
    await page.getByRole("menuitemcheckbox", { name: "Autosave" }).click();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
    await clickHeader(page, "orders");
    await clickHeader(page, "users", ["Shift"]);
    await page.keyboard.press("Shift+ArrowRight");
    await expect(selectedTables(page)).toBeVisible();
    const documentBefore = await exportedDocument(page);
    const editorBefore = await editorNow(page);

    await expectTourInNewTab(page, () => chooseMenuItem(page, "Help", tourItem));
    await expectTourInNewTab(page, async () => {
      await page.keyboard.press("ControlOrMeta+k");
      const palette = page.getByRole("dialog", { name: "Command palette" });
      await palette.getByRole("combobox").fill("take the tour");
      await expect(palette.getByRole("option", { name: tourItem }).first()).toBeVisible();
      await page.keyboard.press("Enter");
    });

    expect(await editorNow(page)).toEqual(editorBefore);
    expect(await exportedDocument(page)).toBe(documentBefore);
  });
}
