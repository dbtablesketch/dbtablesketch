// Merging a linked file that changed elsewhere, in the design preview (PG-19): the dialog with its
// conflicts, the reasons why there is no merge, the save status and the message. Nothing is written.
import { expect, test, type Locator, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { saveStatus } from "./saving-editor-pages";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";
import { comparedCanvas, exitCompare } from "./version-compare-pages";
import { drawnTables } from "./version-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

const mergeDialog = (page: Page) => page.getByRole("dialog", { name: "Merge changes" });
const oldChoice = (page: Page) => page.getByRole("dialog", { name: "The file changed on disk" });
const conflictRows = (page: Page) => mergeDialog(page).getByRole("listitem");
const conflictRow = (page: Page, name: string) => conflictRows(page).filter({ hasText: name });
const mine = (scope: Locator) => scope.locator('input[value="mine"]');
const theirs = (scope: Locator) => scope.locator('input[value="other"]');
const dialogButton = (dialog: Locator, name: string) =>
  dialog.getByRole("button", { name, exact: true });
const message = (page: Page, text: string) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });

async function openShop(page: Page, query: string): Promise<void> {
  await page.goto(`${basePath}/d/online-shop${query}`);
  await expect(drawnTables(page).first()).toBeVisible();
}

/** Presses Tab until the element has the focus. */
async function tabTo(page: Page, target: Locator): Promise<void> {
  await expect(async () => {
    await page.keyboard.press("Tab");
    await expect(target).toBeFocused({ timeout: 100 });
  }).toPass({ intervals: [0] });
}

test("PG-19.3 each conflict has the value before, mine and theirs, and Mine is chosen", async ({
  page,
}) => {
  await openShop(page, "?show=merge");
  await expect(conflictRows(page)).toHaveCount(5);
  await expect(mergeDialog(page)).toContainText("3 other changes from the file are merged");
  for (const row of await conflictRows(page).all()) {
    await expect(mine(row)).toBeChecked();
    await expect(theirs(row)).not.toBeChecked();
  }

  const typeRow = conflictRow(page, "orders.status");
  await expect(typeRow.locator("[data-conflict-before]")).toHaveText(/Before\s+varchar\(20\)/);
  await expect(typeRow.getByRole("radio", { name: "Mine varchar(40)" })).toBeChecked();
  await expect(typeRow.getByRole("radio", { name: "Theirs order_status" })).toBeVisible();

  const deletedByMe = conflictRow(page, "wishlists");
  await expect(deletedByMe).toContainText(
    "You deleted the table wishlists. The file has 2 new columns in it.",
  );
  await expect(deletedByMe).toContainText("shared_with_email_address, is_gift_list");
  await expect(deletedByMe.getByRole("radio", { name: "Keep it deleted" })).toBeChecked();
  await expect(deletedByMe.getByRole("radio", { name: "Take theirs" })).toBeVisible();

  const deletedByThem = conflictRow(page, "archived_orders");
  await expect(deletedByThem).toContainText("The file no longer has the table archived_orders.");
  await expect(deletedByThem.getByRole("radio", { name: "Keep mine" })).toBeChecked();
  await expect(deletedByThem.getByRole("radio", { name: "Delete it too" })).toBeVisible();
});

test("PG-19.3 Cancel leaves the unsaved state, and Save asks again with Mine chosen", async ({
  page,
}) => {
  await openShop(page, "?show=merge");
  await dialogButton(mergeDialog(page), "Theirs for all").click();
  await dialogButton(mergeDialog(page), "Cancel").click();
  await expect(mergeDialog(page)).toHaveCount(0);
  await expect(saveStatus(page)).toHaveText("unsaved changes");
  await expect(message(page, "Merged")).toHaveCount(0);

  await page.keyboard.press("ControlOrMeta+s");
  await expect(mergeDialog(page)).toContainText("Theirs chosen for 0 of 5");
  await page.keyboard.press("Escape");
  await expect(mergeDialog(page)).toHaveCount(0);
  await expect(saveStatus(page)).toHaveText("unsaved changes");
});

test("PG-19.3 the dialog is answered by keyboard alone, and Enter on a choice merges nothing", async ({
  page,
}) => {
  await openShop(page, "?show=merge");
  const typeRow = conflictRow(page, "orders.status");
  await tabTo(page, mine(typeRow));
  await page.keyboard.press("ArrowDown");
  await expect(theirs(typeRow)).toBeChecked();
  await expect(theirs(typeRow)).toBeFocused();
  await expect(mergeDialog(page).getByRole("status")).toHaveText("Theirs chosen for 1 of 5");
  await page.keyboard.press("Enter");
  await expect(mergeDialog(page)).toBeVisible();

  await tabTo(page, dialogButton(mergeDialog(page), "Merge"));
  await page.keyboard.press("Enter");
  await expect(mergeDialog(page)).toHaveCount(0);
  // The three without a question and the one that was taken.
  await expect(message(page, "Merged 4 changes from orders.dbts.json.")).toBeVisible();
  await expect(saveStatus(page)).toHaveText("saved now");
});

test("PG-19.3 with 60 conflicts, choosing for all changes each row, and one can differ", async ({
  page,
}) => {
  await openShop(page, "?show=merge-many");
  await expect(conflictRows(page)).toHaveCount(60);
  const chosen = (side: "mine" | "other") =>
    mergeDialog(page).locator(`input[value="${side}"]:checked`);
  await expect(chosen("mine")).toHaveCount(60);

  await dialogButton(mergeDialog(page), "Theirs for all").focus();
  await page.keyboard.press("Enter");
  await expect(chosen("other")).toHaveCount(60);
  await expect(chosen("mine")).toHaveCount(0);

  const lastRow = conflictRow(page, "sales_region_60.total");
  await lastRow.getByText("Mine", { exact: true }).click();
  await expect(mine(lastRow)).toBeChecked();
  await expect(mergeDialog(page).getByRole("status")).toHaveText("Theirs chosen for 59 of 60");

  await dialogButton(mergeDialog(page), "Mine for all").click();
  await expect(chosen("mine")).toHaveCount(60);
  await expect(dialogButton(mergeDialog(page), "Merge")).toBeInViewport();
});

test("PG-19.8 the dialog keeps Overwrite and Open the file's version", async ({ page }) => {
  await openShop(page, "?show=merge");
  await dialogButton(mergeDialog(page), "Overwrite").click();
  await expect(mergeDialog(page)).toHaveCount(0);
  await expect(message(page, "Saved to orders.dbts.json")).toBeVisible();

  await openShop(page, "?show=merge");
  await dialogButton(mergeDialog(page), "Open the file's version").click();
  await expect(mergeDialog(page)).toHaveCount(0);
  await expect(message(page, "Opened the version of orders.dbts.json on disk")).toBeVisible();
});

const refusals = [
  { reason: "other_diagram", words: "The file now holds another diagram" },
  { reason: "newer_format", words: "saved by a newer version of the app" },
  { reason: "unreadable", words: "cannot be read as a diagram" },
];

for (const { reason, words } of refusals) {
  test(`PG-19.8 the old choice says why nothing is merged (${reason})`, async ({ page }) => {
    await openShop(page, `?show=merge-refused&reason=${reason}`);
    await expect(oldChoice(page)).toContainText(words);
    await expect(dialogButton(oldChoice(page), "Overwrite")).toBeVisible();
    await expect(dialogButton(oldChoice(page), "Open the file's version")).toBeVisible();
    await expect(dialogButton(oldChoice(page), "Save as a copy")).toHaveCount(0);
    await expect(mergeDialog(page)).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(oldChoice(page)).toHaveCount(0);
    await expect(saveStatus(page)).toHaveText("unsaved changes");
  });
}

test("PG-19.8 a locked file offers Save as a copy in place of Overwrite", async ({ page }) => {
  await openShop(page, "?show=merge-refused&reason=other_is_locked");
  await expect(oldChoice(page)).toContainText("The diagram in the file is locked");
  await expect(dialogButton(oldChoice(page), "Overwrite")).toHaveCount(0);
  await tabTo(page, dialogButton(oldChoice(page), "Save as a copy"));
  await page.keyboard.press("Enter");
  await expect(oldChoice(page)).toHaveCount(0);
  await expect(message(page, "Copy made")).toBeVisible();
});

test("PG-19.2 PG-19.5 PG-19.7 the save status merges by keyboard, and Undo takes it back", async ({
  page,
}) => {
  await openShop(page, "?show=file-changed-status");
  await expect(saveStatus(page)).toHaveText("The file changed elsewhere.");
  await expect(saveStatus(page)).toHaveAttribute("title", "Merge the changes and save");
  await saveStatus(page).focus();
  await page.keyboard.press("Enter");

  const merged = message(page, "Merged 3 changes from orders.dbts.json.");
  await expect(merged).toBeVisible();
  await expect(mergeDialog(page)).toHaveCount(0);
  await expect(saveStatus(page)).toHaveText("saved now");
  await merged.getByRole("button", { name: "Undo" }).click();
  await expect(message(page, "Undone: Merge changes from orders.dbts.json")).toBeVisible();
  await expect(merged).toHaveCount(0);
});

test("PG-19.2 View after a merge opens compare mode, and leaving it goes back to the canvas", async ({
  page,
}) => {
  await openShop(page, "?show=file-changed-status");
  await saveStatus(page).click();
  await message(page, "Merged 3 changes").getByRole("button", { name: "View" }).click();
  await expect(comparedCanvas(page)).toBeVisible();
  await exitCompare(page).click();
  await expect(comparedCanvas(page)).toHaveCount(0);
  await expect(page.locator("[data-editor-region=canvas]")).toBeFocused();
});

for (const { query, dialog } of [
  { query: "?show=merge", dialog: mergeDialog },
  { query: "?show=merge-many", dialog: mergeDialog },
  { query: "?show=merge-refused", dialog: oldChoice },
  { query: "?show=merge-refused&reason=other_is_locked", dialog: oldChoice },
]) {
  test(`PG-19.3 PG-19.8 ${query} is whole at 360 pixels and has no axe violations`, async ({
    page,
  }) => {
    await openShop(page, query);
    await expect(dialog(page)).toBeVisible();
    await expectNoAxeViolationsInBothThemes(page, query);
    await page.setViewportSize({ width: 360, height: 700 });
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await expect.poll(() => cutOffIn(dialog(page)), { message: colorScheme }).toEqual([]);
      for (const button of await dialog(page).getByRole("button").all()) {
        await expect(button).toBeInViewport({ ratio: 1 });
      }
    }
  });
}

test("PG-19.2 PG-19.7 the status and the message have no axe violations, and the message fits a phone", async ({
  page,
}) => {
  await openShop(page, "?show=file-changed-status");
  await expect(saveStatus(page)).toHaveText("The file changed elsewhere.");
  await expectNoAxeViolationsInBothThemes(page, "the status of a changed file");
  await page.setViewportSize({ width: 360, height: 700 });
  // The status is not shown on a phone, where Save does the same.
  await page.keyboard.press("ControlOrMeta+s");
  const merged = message(page, "Merged 3 changes from orders.dbts.json.");
  for (const name of ["View", "Undo"]) {
    await expect(merged.getByRole("button", { name })).toBeInViewport({ ratio: 1 });
  }
  expect(await cutOffIn(merged)).toEqual([]);
});

/** What in the element is wider than its box, or reaches over the element's own sides. */
function cutOffIn(scope: Locator): Promise<string[]> {
  return scope.evaluate((root) => {
    const bounds = root.getBoundingClientRect();
    return [root, ...root.querySelectorAll<HTMLElement>("*")].flatMap((element) => {
      const box = element.getBoundingClientRect();
      // What only a screen reader reads is one pixel wide.
      if (box.width <= 1) {
        return [];
      }
      const isCutOff =
        box.left < bounds.left - 1 ||
        box.right > bounds.right + 1 ||
        (getComputedStyle(element).display !== "inline" &&
          element.scrollWidth > element.clientWidth + 1 &&
          element.clientWidth > 0);
      return isCutOff ? [`${element.tagName}: ${element.textContent?.trim().slice(0, 60)}`] : [];
    });
  });
}
