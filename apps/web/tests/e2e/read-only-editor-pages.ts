// Steps of the editor for somebody who may not change the diagram (TM-03.4), shared by the design
// preview and the server build: the online shop with its panels and menus, where nothing edits.
import { expect, type Page } from "@playwright/test";

import { idleBackspace } from "./browser-abilities";
import {
  boxOf,
  card,
  clickHeader,
  emptyCanvasPoint,
  header,
  objectCounts,
} from "./canvas-behavior-pages";
import { codeText, readOnlyBadge, showView, wholeCode } from "./code-mode-pages";
import { drawnTables, historyTab, openHistoryTab, tagButton, versionRow } from "./version-pages";

export const levelBadge = (page: Page) => page.getByRole("banner").locator("[data-level-badge]");
export const cannotChange = "You can open this diagram, but not change it.";

/** The badge says the level in words, and screen readers hear what it means. */
export async function expectLevelBadge(
  page: Page,
  words: "View only" | "Can comment",
): Promise<void> {
  await expect(levelBadge(page)).toHaveCount(1);
  await expect(levelBadge(page)).toContainText(words);
  await expect(levelBadge(page)).toContainText(cannotChange);
}

/** Where the orders are from the users, in screen pixels at the zoom they are drawn at. */
async function ordersOffset(page: Page): Promise<{ x: number; y: number }> {
  const users = await boxOf(card(page, "users"));
  const orders = await boxOf(card(page, "orders"));
  return { x: Math.round(orders.x - users.x), y: Math.round(orders.y - users.y) };
}

/** Dragging, every key that edits, a double-click and the right-click menu change nothing. */
export async function expectCanvasCannotBeEdited(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const tools = page.getByRole("toolbar", { name: "Canvas tools" });
  // Whoever may comment may put a thread on the canvas (DS-11.4), which changes nothing in the diagram.
  for (const tool of await tools.locator("button:not([data-thread-tool])").all()) {
    await expect(tool).toBeDisabled();
  }
  await page.keyboard.press("Shift+1");
  const tableCount = await drawnTables(page).count();
  const noteCount = await page.locator("[data-note-node]").count();
  const countsBefore = await objectCounts(page).allTextContents();
  expect(countsBefore).not.toEqual([]);
  const offset = await ordersOffset(page);

  const headerBox = await boxOf(header(page, "orders"));
  const grip = { x: headerBox.x + 40, y: headerBox.y + headerBox.height / 2 };
  await page.mouse.move(grip.x, grip.y);
  await page.mouse.down();
  await page.mouse.move(grip.x + 80, grip.y + 60, { steps: 6 });
  await page.mouse.up();
  expect(await ordersOffset(page)).toEqual(offset);

  await clickHeader(page, "orders");
  for (const key of [
    "Delete",
    ...idleBackspace(page),
    "ControlOrMeta+z",
    "ControlOrMeta+Shift+z",
    "ArrowRight",
    "Alt+ArrowRight",
    "ControlOrMeta+d",
    "ControlOrMeta+x",
    "ControlOrMeta+v",
    "ControlOrMeta+g",
    "ControlOrMeta+Enter",
    "ControlOrMeta+'",
    "ControlOrMeta+s",
    "ControlOrMeta+i",
    "ControlOrMeta+,",
    "t",
    "n",
    "F2",
  ]) {
    await page.keyboard.press(key);
  }
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // The open table in the list shows its fields, and none takes typing.
  await expect(page.locator('[data-table-item="orders"] input').first()).toBeVisible();
  await expect(page.locator('[data-table-item="orders"] input:enabled')).toHaveCount(0);

  const emptyPoint = await emptyCanvasPoint(page);
  await page.mouse.dblclick(emptyPoint.x, emptyPoint.y);
  await page.mouse.click(emptyPoint.x, emptyPoint.y, { button: "right" });
  await expect(page.getByRole("menu")).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Select every table" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: /^(Add|Paste|Delete)/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await header(page, "orders").click({ button: "right", position: { x: 40, y: 12 } });
  await expect(page.getByRole("menuitem", { name: "View docs" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: /^(Rename|Delete|Duplicate)/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);

  await page.locator("[data-note-node]").first().dispatchEvent("dblclick");
  await expect(page.locator("[data-note-node] textarea")).toHaveCount(0);

  await expect(drawnTables(page)).toHaveCount(tableCount);
  await expect(page.locator("[data-note-node]")).toHaveCount(noteCount);
  await expect(objectCounts(page)).toHaveText(countsBefore);
  expect(await ordersOffset(page)).toEqual(offset);
}

/** What saves or replaces the diagram is disabled in the File menu, and the rest works. */
export async function expectFileMenuOnlyReads(page: Page): Promise<void> {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "File" })
    .click();
  for (const name of [/^Save(?! as| to)/, /^Tag a version/, /^Import/, /^Diagram settings/]) {
    await expect(page.getByRole("menuitem", { name })).toHaveAttribute("aria-disabled", "true");
  }
  for (const name of [/^Export/, /^Make a copy/, /^Version history/]) {
    await expect(page.getByRole("menuitem", { name })).not.toHaveAttribute("aria-disabled", "true");
  }
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
}

/** History lists the versions; tagging and restoring are disabled, with the reason. */
export async function expectHistoryOnlyReads(page: Page, versionName: string): Promise<void> {
  await openHistoryTab(page);
  await expect(tagButton(page)).toBeDisabled();
  await expect(historyTab(page).locator("[data-history-read-only]")).toHaveText(cannotChange);
  await versionRow(page, versionName).press("Shift+F10");
  await expect(page.getByRole("menuitem", { name: "Restore" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  await expect(page.getByRole("menuitem", { name: "Compare with current" })).not.toHaveAttribute(
    "aria-disabled",
    "true",
  );
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
}

/** The code shows and takes no typing. */
export async function expectCodeCannotBeTyped(page: Page): Promise<void> {
  await showView(page, "Code");
  await expect(readOnlyBadge(page)).toHaveText("Read only");
  await expect(codeText(page)).toHaveAttribute("aria-readonly", "true");
  const codeBefore = await wholeCode(page);
  await codeText(page).click();
  await page.keyboard.type("Table mine");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("ControlOrMeta+x");
  expect(await wholeCode(page)).toBe(codeBefore);
  await showView(page, "Canvas");
}
