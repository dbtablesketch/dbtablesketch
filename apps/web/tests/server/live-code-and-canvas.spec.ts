// One person draws while another types (RT-06.5), against the real binary: the code of who is typing
// follows the canvas of the other, and what they typed stays, with errors in it too.
import type { Page } from "@playwright/test";

import { card } from "../e2e/canvas-behavior-pages";
import {
  codeErrorCount,
  putCursorBehind,
  textAroundCursor,
  wholeCode,
} from "../e2e/code-mode-pages";
import {
  addLines,
  expectSameCode,
  openCodeForBoth,
  renameTableOnCanvas,
  splitViewport,
} from "./live-code-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: splitViewport });

const status = (page: Page) => page.getByTestId("saved-state");

test("RT-06.5 a table renamed on the canvas changes its lines in the code of who is typing in another", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { ada, bea } = await openCodeForBoth({ page, request, browser, origin: server.origin });
  await addLines(bea.page, "categories", "  // é😀");
  await expect.poll(() => wholeCode(ada.page)).toContain("  // é😀");
  await putCursorBehind(bea.page, "  // é😀");
  const typed = " and a sentence that is long enough to go on while a table gets its name";
  await Promise.all([
    bea.page.keyboard.type(typed, { delay: 60 }),
    renameTableOnCanvas(ada.page, "users", "people"),
  ]);
  await expect.poll(() => wholeCode(bea.page)).toMatch(/^Table people\b/m);
  expect((await textAroundCursor(bea.page))[0]).toBe(`  // é😀${typed}`);
  await expectSameCode(ada, bea);
  const code = await wholeCode(bea.page);
  expect(code).not.toMatch(/^Table users\b/m);
  expect(code).not.toContain("users.id");
  await expect(status(bea.page)).toHaveText(/^saved /);
  await ada.page.context().close();
});

test("RT-06.5 so it does while that code has errors, which is sent once it reads", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { ada, bea } = await openCodeForBoth({ page, request, browser, origin: server.origin });
  const wrongLine = "  part_id int [ref: > parts.id]";
  await addLines(bea.page, "categories", wrongLine);
  await expect(codeErrorCount(bea.page)).toBeVisible();
  await renameTableOnCanvas(ada.page, "users", "people");
  await expect.poll(() => wholeCode(bea.page)).toMatch(/^Table people\b/m);
  await expect(card(bea.page, "users")).toContainText("people");
  expect(await wholeCode(bea.page)).toContain(wrongLine);
  await expect(codeErrorCount(bea.page)).toBeVisible();

  // The table that is there now has the name that Ada gave it.
  await putCursorBehind(bea.page, "[ref: > parts");
  for (let count = 0; count < "parts".length; count += 1) {
    await bea.page.keyboard.press("Backspace");
  }
  await bea.page.keyboard.type("people");
  await expect(card(ada.page, "categories")).toContainText("part_id");
  await expect(codeErrorCount(bea.page)).toHaveCount(0);
  await expect(status(bea.page)).toHaveText(/^saved /);
  await expectSameCode(ada, bea);
  await ada.page.context().close();
});
