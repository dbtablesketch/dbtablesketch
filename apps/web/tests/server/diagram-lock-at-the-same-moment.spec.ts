// What a lock refuses (DM-12.6), against the real binary: a change made at the same moment, text that
// was still being typed, and changes made without a network, on a page that is gone too. Each is named
// in the list of refused changes, and Save as a copy keeps it.
import type { Page } from "@playwright/test";

import { clickHeader } from "../e2e/canvas-behavior-pages";
import { showView, wholeCode } from "../e2e/code-mode-pages";
import { lockDiagram, unlockButton } from "../e2e/diagram-lock-pages";
import { admin } from "./account-steps";
import { expectLocked, isStoredLocked, openForAdaAndBea, refusedList } from "./diagram-lock-steps";
import { onlineShopId, openOnlineShop, storedDocument } from "./diagram-steps";
import { addLines, openCodeForBoth, splitViewport } from "./live-code-steps";
import { changeAtTheSameMoment, keptChangeCount } from "./live-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const lockedByAda = `${admin.name} locked this diagram.`;
const nameField = (page: Page, columnId: string) =>
  page.locator(`[data-column-name="${columnId}"]`);

async function openInList(page: Page, tableId: string): Promise<void> {
  await clickHeader(page, tableId);
  await page.getByRole("tab", { name: "Tables" }).click();
  await expect(page.getByRole("list", { name: `Columns of ${tableId}` })).toBeVisible();
}

/** Types a name as a person does, without leaving the field. */
async function typeColumnName(page: Page, columnId: string, name: string): Promise<void> {
  await nameField(page, columnId).click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type(name);
}

async function renameColumn(page: Page, columnId: string, name: string): Promise<void> {
  await typeColumnName(page, columnId, name);
  await page.keyboard.press("Tab");
}

async function storedColumnNames(page: Page, diagramId?: string): Promise<string[]> {
  const { document } = await storedDocument(page, diagramId);
  return document.schema.tables.flatMap(({ columns }) => columns.map(({ name }) => name));
}

/** Save as a copy in the list: the copy opens, is not locked and has the column; the shop has not. */
async function expectSavedAsCopy(page: Page, columnName: string): Promise<void> {
  await refusedList(page).getByRole("button", { name: "Save as a copy" }).click();
  await expect(page.getByTestId("editor-title")).toHaveText("Copy of Online shop");
  await expect(refusedList(page)).toHaveCount(0);
  await expectLocked(page, false);
  const copyId = new URL(page.url()).pathname.split("/").at(-1)!;
  expect(copyId).not.toBe(onlineShopId);
  expect(await storedColumnNames(page, copyId)).toContain(columnName);
  expect(await isStoredLocked(page, copyId)).toBe(false);
  expect(await storedColumnNames(page)).not.toContain(columnName);
  expect(await isStoredLocked(page)).toBe(true);
}

test("DM-12.6 a change made at the moment of the lock is in the list, and in the copy of it", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { ada, bea } = await openForAdaAndBea({ page, request, browser, origin: server.origin });
  await openInList(bea.page, "users");
  await changeAtTheSameMoment(
    { ...ada, change: () => lockDiagram(ada.page) },
    { ...bea, change: () => renameColumn(bea.page, "users.email", "contact") },
  );
  const refused = refusedList(bea.page).getByRole("listitem");
  await expect(refused).toHaveCount(1);
  await expect(refused).toContainText(`was not applied: ${lockedByAda}`);
  await expect(refused).toContainText("You wrote: contact");
  await expect(refusedList(ada.page)).toHaveCount(0);
  await expectSavedAsCopy(bea.page, "contact");
  await ada.page.context().close();
});

test("DM-12.6 a name that is still being typed when the diagram is locked is in the list", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { ada, bea } = await openForAdaAndBea({ page, request, browser, origin: server.origin });
  await openInList(bea.page, "users");
  await typeColumnName(bea.page, "users.email", "contact");
  await lockDiagram(ada.page);
  await expect(refusedList(bea.page)).toContainText(`was not applied: ${lockedByAda}`);
  await expectSavedAsCopy(bea.page, "contact");
  await ada.page.context().close();
});

test("DM-12.6 a change that came before the lock stays, and nobody is told of it", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { ada, bea } = await openForAdaAndBea({ page, request, browser, origin: server.origin });
  await openInList(bea.page, "users");
  await changeAtTheSameMoment(
    { ...bea, change: () => renameColumn(bea.page, "users.email", "contact") },
    { ...ada, change: () => lockDiagram(ada.page) },
  );
  await expectLocked(bea.page, true);
  expect(await storedColumnNames(page)).toContain("contact");
  await expect(refusedList(bea.page)).toHaveCount(0);
  await ada.page.context().close();
});

test("DM-12.6 changes made without a network before the lock was known are in one list", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { ada, bea } = await openForAdaAndBea({ page, request, browser, origin: server.origin });
  await openInList(bea.page, "users");
  bea.connection.loseNetwork();
  await renameColumn(bea.page, "users.email", "contact");
  await renameColumn(bea.page, "users.phone", "mobile");
  await expect(bea.page.getByTestId("saved-state")).toHaveText("Offline. 2 changes are waiting.");
  await lockDiagram(ada.page);
  await expect.poll(() => isStoredLocked(page)).toBe(true);

  await bea.connection.comeOnline();
  await expect(refusedList(bea.page).getByRole("listitem")).toHaveCount(2);
  for (const name of ["contact", "mobile"]) {
    await expect(refusedList(bea.page)).toContainText(`You wrote: ${name}`);
  }
  await expect(unlockButton(bea.page)).toBeAttached();
  await expectSavedAsCopy(bea.page, "mobile");
  await ada.page.context().close();
});

test("DM-12.6 changes that a closed page left are named and kept too", async ({
  page,
  context,
  request,
  browser,
  server,
}) => {
  const { ada, bea } = await openForAdaAndBea({ page, request, browser, origin: server.origin });
  await openInList(bea.page, "users");
  bea.connection.loseNetwork();
  await renameColumn(bea.page, "users.email", "contact");
  await expect.poll(() => keptChangeCount(bea.page)).toBe(1);
  await bea.page.close();
  await lockDiagram(ada.page);
  await expect.poll(() => isStoredLocked(ada.page)).toBe(true);

  const nextPage = await context.newPage();
  await openOnlineShop(nextPage);
  await nextPage
    .getByTestId("recovery-offer")
    .getByRole("button", { name: "Restore changes" })
    .click();
  await expect(refusedList(nextPage)).toContainText("was not applied:");
  await expect(refusedList(nextPage)).toContainText("You wrote: contact");
  await expectSavedAsCopy(nextPage, "contact");
  await ada.page.context().close();
});

test.describe("in the code", () => {
  test.use({ viewport: splitViewport });

  test("DM-12.6 code typed at the moment of the lock is in the list, and in the copy's code", async ({
    page,
    request,
    browser,
    server,
  }) => {
    const { ada, bea } = await openCodeForBoth({ page, request, browser, origin: server.origin });
    await changeAtTheSameMoment(
      { ...ada, change: () => lockDiagram(ada.page) },
      { ...bea, change: () => addLines(bea.page, "categories", "  motto text") },
    );
    await expect(refusedList(bea.page)).toContainText(lockedByAda);
    await expect(refusedList(bea.page)).toContainText("motto text");
    await expectSavedAsCopy(bea.page, "motto");
    await showView(bea.page, "Code");
    expect(await wholeCode(bea.page)).toContain("motto text");
    await ada.page.context().close();
  });
});
