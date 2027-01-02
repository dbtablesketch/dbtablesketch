// The others' cursors in the code, against the real binary (RT-02.4, RT-02.9): Ada, the admin, and Bea,
// a member in the test's own page.
import type { Page } from "@playwright/test";

import {
  codeErrorCount,
  codeText,
  pasteCode,
  putCursorBehind,
  showView,
  wholeCode,
} from "../e2e/code-mode-pages";
import { admin } from "./account-steps";
import { addLines, openCodeForBoth, splitViewport, tableLine } from "./live-code-steps";
import {
  avatarNamed,
  codeCursors,
  codeSelections,
  lineWithCursor,
  otherPointers,
  outlineOf,
  pointAt,
  selectTable,
} from "./presence-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: splitViewport });

const cursorName = (page: Page) => codeCursors(page).locator("[data-name]");

async function toggleOtherCursors(page: Page): Promise<void> {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "View" })
    .click();
  await page.getByRole("menuitemcheckbox", { name: "Show other cursors" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
}

test("RT-02.4 a cursor has its person's name, which goes after a while until the mouse is there", async ({
  page,
  request,
  browser,
  server,
}) => {
  // Two editors with their code open and the wait until the name goes, which is what the test is about.
  test.slow();
  const { ada, bea } = await openCodeForBoth({ page, request, browser, origin: server.origin });
  const ordersLine = await tableLine(ada.page, "orders");
  // Nobody has a cursor before they were in the code.
  await expect(codeCursors(bea.page)).toHaveCount(0);
  await putCursorBehind(ada.page, ordersLine);
  await putCursorBehind(bea.page, ordersLine);
  await expect(lineWithCursor(bea.page)).toHaveText(ordersLine);
  await expect(cursorName(bea.page)).toHaveAttribute("data-name", admin.name);
  await expect(codeCursors(bea.page)).toHaveAttribute("aria-hidden", "true");
  // The name is no text of the code, and goes after a while until the mouse is there.
  expect(await wholeCode(bea.page)).not.toContain(admin.name);
  await expect(cursorName(bea.page)).toBeHidden({ timeout: 10_000 });
  await codeCursors(bea.page).hover();
  await expect(cursorName(bea.page)).toBeVisible();
  await ada.page.context().close();
});

test("RT-02.4 a cursor and a selection stay at their text when lines come in above, and go with the code", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { ada, bea } = await openCodeForBoth({ page, request, browser, origin: server.origin });
  const ordersLine = await tableLine(ada.page, "orders");
  await putCursorBehind(ada.page, ordersLine);
  await expect(lineWithCursor(bea.page)).toHaveText(ordersLine);

  await ada.page.keyboard.press("Shift+Home");
  await expect(codeSelections(bea.page)).toHaveText(ordersLine);
  await addLines(bea.page, "users", "  nickname text\n  // a comment\n");
  await expect.poll(() => wholeCode(ada.page)).toContain("  // a comment\n");
  await putCursorBehind(bea.page, ordersLine);
  await expect(codeSelections(bea.page)).toHaveText(ordersLine);
  // Ada's place was told in the text before that one, and her next one is in the new text.
  await ada.page.keyboard.press("End");
  await expect(codeSelections(bea.page)).toHaveCount(0);
  await expect(lineWithCursor(bea.page)).toHaveText(ordersLine);

  await showView(ada.page, "Canvas");
  await expect(codeCursors(bea.page)).toHaveCount(0);
  await ada.page.context().close();
});

test("RT-02.4 a cursor in code that is only typed is where that is typed, and behind it once it is sent", async ({
  page,
  request,
  browser,
  server,
}) => {
  // Two editors with their code open, and every step needs the one before it.
  test.slow();
  const { ada, bea } = await openCodeForBoth({ page, request, browser, origin: server.origin });
  const ordersLine = await tableLine(ada.page, "orders");
  await putCursorBehind(bea.page, ordersLine);
  await putCursorBehind(ada.page, ordersLine);
  await expect(lineWithCursor(bea.page)).toHaveText(ordersLine);

  // Code with an error stays with Ada, and a line of Bea's comes in above it.
  await pasteCode(ada.page, "\n  delivered_at timestamp [");
  await expect(codeErrorCount(ada.page)).toBeVisible();
  await addLines(bea.page, "users", "  nickname text");
  await expect.poll(() => wholeCode(ada.page)).toContain("  nickname text");
  await putCursorBehind(bea.page, ordersLine);
  await expect(lineWithCursor(bea.page)).toHaveText(ordersLine);
  expect(await wholeCode(bea.page)).not.toContain("delivered_at");

  await ada.page.keyboard.press("Backspace");
  await expect.poll(() => wholeCode(bea.page)).toContain("delivered_at timestamp");
  await expect(lineWithCursor(bea.page)).toHaveText(/^\s*delivered_at timestamp\s*$/);
  await ada.page.context().close();
});

test("RT-02.4 the cursors are there again when the code is closed and opened", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { ada, bea } = await openCodeForBoth({ page, request, browser, origin: server.origin });
  const ordersLine = await tableLine(ada.page, "orders");
  await putCursorBehind(ada.page, ordersLine);
  await putCursorBehind(bea.page, ordersLine);
  await expect(lineWithCursor(bea.page)).toHaveText(ordersLine);
  await showView(bea.page, "Canvas");
  // The text changes while Bea does not look at it.
  await addLines(ada.page, "users", "  nickname text");
  await putCursorBehind(ada.page, ordersLine);
  await showView(bea.page, "Split");
  await expect.poll(() => wholeCode(bea.page)).toContain("  nickname text");
  await putCursorBehind(bea.page, ordersLine);
  await expect(lineWithCursor(bea.page)).toHaveText(ordersLine);
  await ada.page.context().close();
});

test("RT-02.4 somebody who comes later sees where the others are in the code", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { ada, bea } = await openCodeForBoth({ page, request, browser, origin: server.origin });
  const ordersLine = await tableLine(bea.page, "orders");
  await putCursorBehind(bea.page, ordersLine);
  await addLines(ada.page, "users", "  nickname text");
  await expect.poll(() => wholeCode(bea.page)).toContain("  nickname text");
  await ada.page.reload();
  await expect(codeText(ada.page)).toContainText(/\S/);
  await putCursorBehind(ada.page, ordersLine);
  await expect(lineWithCursor(ada.page)).toHaveText(ordersLine);
  await ada.page.context().close();
});

test("RT-02.9 Show other cursors hides pointers and cursors in this browser, not people and outlines", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { ada, bea } = await openCodeForBoth({ page, request, browser, origin: server.origin });
  const ordersLine = await tableLine(ada.page, "orders");
  await putCursorBehind(bea.page, ordersLine);
  await selectTable(ada.page, "users");
  await putCursorBehind(ada.page, ordersLine);
  await pointAt(ada.page, { x: 150, y: 120 });
  await expect(otherPointers(bea.page)).toHaveCount(1);
  await expect(codeCursors(bea.page)).toHaveCount(1);
  const outlineCount = await bea.page.locator("[data-other-selection]").count();

  await toggleOtherCursors(bea.page);
  await expect(otherPointers(bea.page)).toHaveCount(0);
  await expect(codeCursors(bea.page)).toHaveCount(0);
  await expect(avatarNamed(bea.page, `${admin.name}, editing`)).toBeVisible();
  await expect(bea.page.locator("[data-other-selection]")).toHaveCount(outlineCount);
  await ada.page.context().close();
});

test("RT-02.9 Show other cursors stays off after a reload, until it is turned on again", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { ada, bea } = await openCodeForBoth({ page, request, browser, origin: server.origin });
  await selectTable(ada.page, "users");
  await putCursorBehind(ada.page, await tableLine(ada.page, "orders"));
  await expect(codeCursors(bea.page)).toHaveCount(1);
  await toggleOtherCursors(bea.page);
  await expect(codeCursors(bea.page)).toHaveCount(0);

  await bea.page.reload();
  await expect(avatarNamed(bea.page, `${admin.name}, editing`)).toBeVisible();
  await selectTable(ada.page, "users");
  await expect(outlineOf(bea.page, "users")).toHaveCount(1);
  await pointAt(ada.page, { x: 160, y: 130 });
  // Longer than a place takes to come.
  await bea.page.waitForTimeout(500);
  await expect(otherPointers(bea.page)).toHaveCount(0);

  await toggleOtherCursors(bea.page);
  await expect(otherPointers(bea.page)).toHaveCount(1);
  await ada.page.context().close();
});
