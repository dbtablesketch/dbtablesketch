// Shared steps of the tests of Code mode with several people (RT-06), against the real binary: Ada, the
// admin, and Bea, a member in the test's own page, both with the online shop open.
import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { clickHeader } from "../e2e/canvas-behavior-pages";
import { pasteCode, putCursorBehind, showView, wholeCode } from "../e2e/code-mode-pages";
import { shareShopWithMember } from "./access-steps";
import { openOnlineShop } from "./diagram-steps";
import {
  followLiveConnection,
  openFollowedShopForAdmin,
  type FollowedConnection,
} from "./live-steps";
import { expect } from "./server-fixture";

/** Wide enough for the canvas's tables beside the code. */
export const splitViewport = { width: 2300, height: 1000 };

export type Person = { page: Page; connection: FollowedConnection };
type People = { page: Page; request: APIRequestContext; browser: Browser; origin: string };

/** Both live, each in the view the test starts with. */
export async function openShopForBoth({
  page,
  request,
  browser,
  origin,
}: People): Promise<{ ada: Person; bea: Person }> {
  await shareShopWithMember(page, request, "edit");
  const connection = await followLiveConnection(page);
  await openOnlineShop(page);
  const ada = await openFollowedShopForAdmin(browser, origin);
  await ada.page.setViewportSize(splitViewport);
  await expect.poll(() => connection.hasJoined()).toBe(true);
  await expect.poll(() => ada.connection.hasJoined()).toBe(true);
  return { ada, bea: { page, connection } };
}

/** The same, both with the code beside the canvas. */
export async function openCodeForBoth(people: People): Promise<{ ada: Person; bea: Person }> {
  const { ada, bea } = await openShopForBoth(people);
  await showView(ada.page, "Split");
  await showView(bea.page, "Split");
  return { ada, bea };
}

/** The first line of a table's block, as the page's code has it. */
export async function tableLine(page: Page, tableName: string): Promise<string> {
  const lines = (await wholeCode(page)).split("\n");
  const line = lines.find((text) => new RegExp(`^Table ${tableName}\\b`).test(text));
  expect(line, `the code has the table ${tableName}`).toBeDefined();
  return line!;
}

/** Puts lines at the start of a table's block. */
export async function addLines(page: Page, tableName: string, lines: string): Promise<void> {
  await putCursorBehind(page, await tableLine(page, tableName));
  await pasteCode(page, `\n${lines}`);
}

/** Gives a table another name in the Inspector. */
export async function renameTableOnCanvas(
  page: Page,
  tableId: string,
  tableName: string,
): Promise<void> {
  await clickHeader(page, tableId);
  await page.getByRole("tab", { name: "Inspector" }).click();
  const field = page
    .getByRole("tabpanel", { name: "Inspector" })
    .getByRole("textbox", { name: "Name", exact: true });
  await expect(field).toHaveValue(tableId);
  await field.fill(tableName);
  await field.press("Tab");
}

/** Waits until both have the same code, which is `code` when it is given, and the server has it. */
export async function expectSameCode(ada: Person, bea: Person, code?: string): Promise<void> {
  await expect.poll(() => bea.connection.hasEveryAnswer()).toBe(true);
  await expect.poll(() => ada.connection.hasEveryAnswer()).toBe(true);
  if (code !== undefined) {
    await expect.poll(() => wholeCode(ada.page)).toBe(code);
    await expect.poll(() => wholeCode(bea.page)).toBe(code);
  }
  await expect
    .poll(async () => (await wholeCode(ada.page)) === (await wholeCode(bea.page)))
    .toBe(true);
}
