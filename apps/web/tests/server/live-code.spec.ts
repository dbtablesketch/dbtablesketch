// Two people in Code mode (RT-06.1 to RT-06.4), against the real binary: each sees what the other
// types, nobody loses a character, and code that is not right yet stays with whoever types it.
import type { Page } from "@playwright/test";

import { card, clickHeader } from "../e2e/canvas-behavior-pages";
import { recordWasmResponses } from "../e2e/core-wasm-pages";
import {
  codeErrorCount,
  codeProblems,
  codeText,
  pasteCode,
  putCursorBehind,
  schemaPauseNotice,
  showView,
  textAroundCursor,
  wholeCode,
} from "../e2e/code-mode-pages";
import { admin } from "./account-steps";
import { openOnlineShop, renameDiagram, storedDocument } from "./diagram-steps";
import {
  addLines,
  expectSameCode,
  openCodeForBoth,
  openShopForBoth,
  splitViewport,
  tableLine,
} from "./live-code-steps";
import { changeAtTheSameMoment, keptCode } from "./live-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: splitViewport });

const status = (page: Page) => page.getByTestId("saved-state");
const recoveryOffer = (page: Page) => page.getByTestId("recovery-offer");
const fixTheErrors = "Fix the errors in the code to save it.";
/** No table has the name `parts`. */
const wrongLine = "  part_id int [ref: > parts.id]";

/** Types one key after the other, as a person does. */
const typeSlowly = (page: Page, text: string) => page.keyboard.type(text, { delay: 40 });

async function storedCode(page: Page): Promise<string | null | undefined> {
  const { document } = await storedDocument(page);
  return (document as typeof document & { dbml_text?: string | null }).dbml_text;
}

test("RT-06.1 code typed by one is in the other's code and on their canvas, and their cursor, selection and scroll place stay", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { ada, bea } = await openCodeForBoth({ page, request, browser, origin: server.origin });
  const line = await tableLine(bea.page, "categories");
  await putCursorBehind(bea.page, line);
  const shownLine = codeText(bea.page).locator(".cm-line", { hasText: line });
  // At the top, so that what comes above it is out of sight.
  await shownLine.evaluate((element) => element.scrollIntoView({ block: "start" }));
  await bea.page.keyboard.press("Shift+Home");
  const selectedText = () => bea.page.evaluate(() => getSelection()?.toString());
  await expect.poll(selectedText).toBe(line);
  const lineTop = async () => {
    const box = await shownLine.boundingBox();
    return Math.round(box?.y ?? -1);
  };
  const topBefore = await lineTop();
  expect(topBefore).toBeGreaterThan(0);

  // Far above the line that Bea has selected.
  await addLines(ada.page, "users", "  nickname text\n  // a comment\n");
  await expect(card(bea.page, "users")).toContainText("nickname");
  await expect.poll(() => wholeCode(bea.page)).toContain("  nickname text\n  // a comment\n");
  expect(await selectedText()).toBe(line);
  await expect.poll(async () => Math.abs((await lineTop()) - topBefore)).toBeLessThanOrEqual(2);
  await expect(codeText(bea.page)).toBeFocused();
  await expectSameCode(ada, bea);
  await expect(status(ada.page)).toHaveText(/^saved /);
  await ada.page.context().close();
});

test("RT-06.3 two people typing in one table's block, also in one line, both keep every character", async ({
  page,
  request,
  browser,
  server,
}) => {
  // Many single key presses, one after the other.
  test.slow();
  const { ada, bea } = await openCodeForBoth({ page, request, browser, origin: server.origin });
  await addLines(ada.page, "users", "  // 😀é alpha bravo carlo\n\n  // ß the other line");
  await expect.poll(() => wholeCode(bea.page)).toContain("// ß the other line");
  await expectSameCode(ada, bea);
  let expected = await wholeCode(ada.page);

  // Where Ada types, where Bea does at the same time, and what each writes there.
  const turns = [
    ["// ß the other line", "// 😀é alpha"],
    ["// 😀é", " carlo"],
    [" carlo", "// 😀é"],
    [" bravo", "  // 😀"],
  ] as const;
  for (const [number, [adasPlace, beasPlace]] of turns.entries()) {
    const adasText = ` ada ${number} é😀 wrote this`;
    const beasText = ` bea ${number} ü wrote that`;
    await putCursorBehind(ada.page, adasPlace);
    await putCursorBehind(bea.page, beasPlace);
    await Promise.all([typeSlowly(ada.page, adasText), typeSlowly(bea.page, beasText)]);
    expect((await textAroundCursor(ada.page))[0].endsWith(adasText)).toBe(true);
    expect((await textAroundCursor(bea.page))[0].endsWith(beasText)).toBe(true);
    // From the end to the start, so that the first text does not move the second one's place.
    const places = [
      { at: expected.indexOf(adasPlace) + adasPlace.length, text: adasText },
      { at: expected.indexOf(beasPlace) + beasPlace.length, text: beasText },
    ].sort((one, other) => other.at - one.at);
    for (const { at, text } of places) {
      expected = expected.slice(0, at) + text + expected.slice(at);
    }
    await expectSameCode(ada, bea, expected);
  }
  expect(await storedCode(bea.page)).toBe(expected);
  await expect(codeErrorCount(ada.page)).toHaveCount(0);
  await ada.page.context().close();
});

test("RT-06.7 undo in the code editor takes back one's own typing alone", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { ada, bea } = await openCodeForBoth({ page, request, browser, origin: server.origin });
  const before = await wholeCode(bea.page);
  await addLines(bea.page, "users", "  beas_column int");
  await expect.poll(() => wholeCode(ada.page)).toContain("  beas_column int");
  await addLines(ada.page, "products", "  adas_column int");
  await expect.poll(() => wholeCode(bea.page)).toContain("  adas_column int");
  await codeText(bea.page).focus();
  await bea.page.keyboard.press("ControlOrMeta+z");
  await expect(card(ada.page, "users")).not.toContainText("beas_column");
  const line = await tableLine(bea.page, "products");
  await expectSameCode(ada, bea, before.replace(line, `${line}\n  adas_column int`));
  await ada.page.context().close();
});

test("RT-06.2 code with errors stays with its person, and the other goes on", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { ada, bea } = await openCodeForBoth({ page, request, browser, origin: server.origin });
  const codeBefore = await wholeCode(ada.page);
  await addLines(bea.page, "categories", wrongLine);
  await expect(codeErrorCount(bea.page)).toBeVisible();
  await expect(schemaPauseNotice(bea.page)).toBeVisible();
  await expect(status(bea.page)).toHaveText(fixTheErrors);
  await bea.page.keyboard.press("ControlOrMeta+s");
  await expect(bea.page.locator("[data-sonner-toast]")).toContainText(fixTheErrors);

  // Ada has a schema that she can change, and nothing of Bea's.
  await addLines(ada.page, "products", "  adas_column int");
  await expect(card(bea.page, "products")).toContainText("adas_column");
  await expect(schemaPauseNotice(ada.page)).toHaveCount(0);
  await expect(codeErrorCount(ada.page)).toHaveCount(0);
  const line = await tableLine(ada.page, "products");
  expect(await wholeCode(ada.page)).toBe(codeBefore.replace(line, `${line}\n  adas_column int`));
  expect(await wholeCode(bea.page)).toContain(wrongLine);
  expect(bea.connection.sentBatches).toEqual([]);

  const question = bea.page.waitForEvent("dialog");
  await bea.page.close({ runBeforeUnload: true });
  const dialog = await question;
  expect(dialog.type()).toBe("beforeunload");
  await dialog.dismiss();

  // Mended, it is everybody's.
  await putCursorBehind(bea.page, wrongLine);
  for (let count = 0; count < " [ref: > parts.id]".length; count += 1) {
    await bea.page.keyboard.press("Backspace");
  }
  await expect(card(ada.page, "categories")).toContainText("part_id");
  await expect(status(bea.page)).toHaveText(/^saved /);
  await expectSameCode(ada, bea);
  await ada.page.context().close();
});

test("RT-06.2 code with errors of a closed tab is offered, and goes back beside what others changed", async ({
  page,
  context,
  request,
  browser,
  server,
}) => {
  const { ada, bea } = await openCodeForBoth({ page, request, browser, origin: server.origin });
  await addLines(bea.page, "categories", wrongLine);
  await expect(codeErrorCount(bea.page)).toBeVisible();
  await expect.poll(() => keptCode(bea.page)).toContain(wrongLine);
  await bea.page.close();
  await addLines(ada.page, "users", "  adas_column int");
  await renameDiagram(ada.page, "Corner shop");
  await expect(status(ada.page)).toHaveText(/^saved /);
  const adasCode = await wholeCode(ada.page);

  const nextPage = await context.newPage();
  await openOnlineShop(nextPage, "Corner shop");
  await recoveryOffer(nextPage).getByRole("button", { name: "Restore changes" }).click();
  await expect(nextPage.getByText("Your code is back in the editor.")).toBeVisible();
  await expect(recoveryOffer(nextPage)).toHaveCount(0);
  await expect(codeErrorCount(nextPage)).toBeVisible();
  await expect(codeProblems(nextPage)).toContainText("parts");
  await expect(status(nextPage)).toHaveText(fixTheErrors);
  const line = await tableLine(ada.page, "categories");
  expect(await wholeCode(nextPage)).toBe(adasCode.replace(line, `${line}\n${wrongLine}`));
  expect(await wholeCode(ada.page)).toBe(adasCode);

  // The table it needs comes, and all of it is sent.
  await putCursorBehind(nextPage, null);
  await pasteCode(nextPage, "\nTable parts {\n  id int [pk]\n}\n");
  await expect(card(ada.page, "categories")).toContainText("part_id");
  await expect(status(nextPage)).toHaveText(/^saved /);
  await expect.poll(() => keptCode(nextPage)).toBe("");
  await ada.page.context().close();
});

test("RT-06.2 kept code whose lines another changed is shown to copy, and theirs stays", async ({
  page,
  context,
  request,
  browser,
  server,
}) => {
  const { ada, bea } = await openCodeForBoth({ page, request, browser, origin: server.origin });
  await addLines(bea.page, "categories", "  // one line");
  await expect.poll(() => wholeCode(ada.page)).toContain("  // one line");
  // An error elsewhere keeps the changed comment here too.
  await addLines(bea.page, "products", wrongLine);
  await expect(codeErrorCount(bea.page)).toBeVisible();
  await putCursorBehind(bea.page, "// one");
  await typeSlowly(bea.page, " that bea wrote in this");
  await expect.poll(() => keptCode(bea.page)).toContain("bea wrote");
  await bea.page.close();
  await putCursorBehind(ada.page, "  // one line");
  await ada.page.keyboard.press("Shift+Home");
  await typeSlowly(ada.page, "// ada");
  await expect(status(ada.page)).toHaveText(/^saved /);

  const nextPage = await context.newPage();
  await openOnlineShop(nextPage);
  await recoveryOffer(nextPage).getByRole("button", { name: "Restore changes" }).click();
  const dialog = nextPage.getByRole("dialog", { name: "Some of your code has no place any more" });
  await expect(dialog).toContainText("// one that bea wrote in this line");
  await expect(dialog.getByRole("button", { name: "Copy text" })).toBeVisible();
  await dialog.getByRole("button", { name: "Close", exact: true }).last().click();
  await expect(dialog).toHaveCount(0);
  const code = await wholeCode(nextPage);
  expect(code).toContain(wrongLine);
  expect(code).toContain("// ada");
  expect(code).not.toContain("bea wrote");
  await ada.page.context().close();
});

test("RT-06.4 code that needs a table deleted at the same moment stays, and says who deleted it", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { ada, bea } = await openCodeForBoth({ page, request, browser, origin: server.origin });
  const typed = "  main_product int [ref: > products.id]";
  await changeAtTheSameMoment(
    {
      ...ada,
      change: async () => {
        await clickHeader(ada.page, "products");
        await ada.page.keyboard.press("Delete");
      },
    },
    { ...bea, change: () => addLines(bea.page, "categories", typed) },
  );
  await expect(
    bea.page.getByText(`Your code no longer fits: ${admin.name} deleted the table products.`),
  ).toBeVisible();
  await expect(codeErrorCount(bea.page)).toBeVisible();
  await expect(codeProblems(bea.page)).toContainText("products");
  await expect(status(bea.page)).toHaveText(fixTheErrors);
  await expect(card(bea.page, "products")).toHaveCount(0);
  expect(await wholeCode(bea.page)).toContain(typed);
  expect(await wholeCode(ada.page)).not.toContain("main_product");
  await expect(codeErrorCount(ada.page)).toHaveCount(0);

  await putCursorBehind(bea.page, typed);
  for (let count = 0; count < " [ref: > products.id]".length; count += 1) {
    await bea.page.keyboard.press("Backspace");
  }
  await expect(card(ada.page, "categories")).toContainText("main_product");
  await expect(status(bea.page)).toHaveText(/^saved /);
  await expectSameCode(ada, bea);
  await ada.page.context().close();
});

test("CM-01.4 the reader of the code loads for who opens the code, and for nobody else", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { ada, bea } = await openShopForBoth({ page, request, browser, origin: server.origin });
  const loadedByAda = recordWasmResponses(ada.page);
  const loadedByBea = recordWasmResponses(bea.page);
  const readersIn = (responses: ReturnType<typeof recordWasmResponses>) =>
    responses.filter((response) => new URL(response.url()).pathname.includes("/dbml"));
  await showView(bea.page, "Split");
  await addLines(bea.page, "users", "  nickname text");
  await expect(card(ada.page, "users")).toContainText("nickname");
  await addLines(bea.page, "users", "  other text");
  await expect(card(ada.page, "users")).toContainText("other");
  expect(readersIn(loadedByBea)).toHaveLength(1);
  expect(readersIn(loadedByAda)).toEqual([]);
  await ada.page.context().close();
});
