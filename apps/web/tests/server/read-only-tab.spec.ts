// View > Read-only on a server (DM-12.9), against the real binary: one person's tab is read-only, sends
// no change and keeps getting everybody else's, and a reload ends it.
import {
  endReadOnlyButton,
  expectFileMenu,
  lockDiagram,
  lockMark,
  readOnlyItem,
  readOnlyMark,
  switchTabReadOnly,
  unlockButton,
  viewMenuButton,
} from "../e2e/diagram-lock-pages";
import { expectCanvasCannotBeEdited, expectCodeCannotBeTyped } from "../e2e/read-only-editor-pages";
import { expectLocked, openForAdaAndBea } from "./diagram-lock-steps";
import { renameDiagram, storedDiagram } from "./diagram-steps";
import { recordWholeSaves } from "./live-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

test("DM-12.9 a read-only tab sends nothing, while the others go on and their changes arrive", async ({
  page,
  request,
  browser,
  server,
}) => {
  // Two editors and a reload take 17 to 33 seconds on a shared Mac.
  test.setTimeout(90_000);
  const { ada, bea } = await openForAdaAndBea({ page, request, browser, origin: server.origin });
  const wholeSaves = recordWholeSaves(bea.page);
  const { revision } = await storedDiagram(page);
  await switchTabReadOnly(bea.page);
  await expect(endReadOnlyButton(bea.page)).toHaveText("Read-only");
  await expectCanvasCannotBeEdited(bea.page);
  await expectCodeCannotBeTyped(bea.page);
  expect(bea.connection.sentBatches).toEqual([]);
  expect(wholeSaves).toEqual([]);
  expect((await storedDiagram(page)).revision).toBe(revision);

  await expect(readOnlyMark(ada.page)).toHaveCount(0);
  await renameDiagram(ada.page, "Corner shop");
  await expect(bea.page.getByTestId("editor-title")).toHaveText("Corner shop");
  await expect(readOnlyMark(bea.page)).toBeVisible();

  await bea.page.reload();
  await expect(bea.page.getByTestId("editor-title")).toHaveText("Corner shop");
  await expect(readOnlyMark(bea.page)).toHaveCount(0);
  await renameDiagram(bea.page, "Market");
  await expect(ada.page.getByTestId("editor-title")).toHaveText("Market");
  await ada.page.context().close();
});

test("DM-12.9 somebody else's lock arrives in a read-only tab, and each mark ends its own", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { ada, bea } = await openForAdaAndBea({ page, request, browser, origin: server.origin });
  await switchTabReadOnly(bea.page);
  await lockDiagram(ada.page);
  await expect(unlockButton(bea.page)).toBeVisible();
  await expect(readOnlyMark(bea.page)).toBeVisible();

  await unlockButton(bea.page).click();
  await expectLocked(ada.page, false);
  await expect(lockMark(bea.page)).toHaveCount(0);
  await expect(readOnlyMark(bea.page)).toBeVisible();
  await expectFileMenu(bea.page, { enabled: [/^Lock diagram/], disabled: [/^Import/] });
  await endReadOnlyButton(bea.page).click();
  await expectFileMenu(bea.page, { enabled: [/^Lock diagram/, /^Import/], disabled: [] });
  await ada.page.context().close();
});

test("DM-12.9 who may only view has no Read-only in the View menu", async ({
  page,
  request,
  browser,
  server,
}) => {
  const people = { page, request, browser, origin: server.origin };
  const { ada, bea } = await openForAdaAndBea(people, "view");
  await viewMenuButton(bea.page).click();
  await expect(bea.page.getByRole("menuitem", { name: /^Zoom in/ })).toBeVisible();
  await expect(readOnlyItem(bea.page)).toHaveCount(0);
  await expect(readOnlyMark(bea.page)).toHaveCount(0);
  await ada.page.context().close();
});
