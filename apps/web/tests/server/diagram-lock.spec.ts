// A locked diagram on a server (DM-12.3, DM-12.5, DM-12.8), against the real binary: everybody who has
// it open sees who locked it and edits again once it is unlocked, and what stands beside the diagram
// goes on. What the lock refuses at the same moment is in diagram-lock-at-the-same-moment.spec.ts.
import { card } from "../e2e/canvas-behavior-pages";
import {
  expectFileMenu,
  lockDiagram,
  lockedAndNamed,
  lockMark,
  unlockButton,
} from "../e2e/diagram-lock-pages";
import { chooseFileMenuItem } from "../e2e/diagram-files";
import { expectCanvasCannotBeEdited, expectCodeCannotBeTyped } from "../e2e/read-only-editor-pages";
import { admin, member } from "./account-steps";
import {
  bubble,
  newPin,
  newThreadField,
  pins,
  storedCanvasThreads,
  threadTool,
} from "./canvas-thread-steps";
import {
  expectLocked,
  isStoredLocked,
  openForAdaAndBea,
  setLockThroughApi,
  toastWith,
} from "./diagram-lock-steps";
import {
  openOnlineShop,
  openOnlineShopFromServer,
  pageInAnotherBrowser,
  renameDiagram,
  storedDiagram,
  storedDocument,
  storeOnlineShop,
} from "./diagram-steps";
import { openWholeShop } from "./discussed-shop";
import {
  messageShown,
  newDiscussionField,
  openDiscussionsTab,
  panelButton,
} from "./discussion-steps";
import { screenPointOf } from "./presence-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

test("DM-12.3 a diagram locked on the server is only looked at in another browser, until one click there", async ({
  page,
  browser,
  server,
}) => {
  await openOnlineShopFromServer(page);
  await lockDiagram(page);
  await expect(unlockButton(page)).toHaveText("Locked");
  await expect.poll(() => isStoredLocked(page)).toBe(true);

  const otherPage = await pageInAnotherBrowser(browser, server.origin);
  await otherPage.setViewportSize({ width: 1600, height: 1000 });
  await openOnlineShop(otherPage);
  await expect(unlockButton(otherPage)).toBeVisible();
  await expectCanvasCannotBeEdited(otherPage);
  await expectCodeCannotBeTyped(otherPage);
  await expectFileMenu(otherPage, {
    enabled: [/^Export/, /^Make a copy/, /^Tag a version/, /^Version history/],
    disabled: [/^Import/, /^Diagram settings/],
  });
  expect((await storedDiagram(page)).revision).toBe(2);

  await unlockButton(otherPage).click();
  await expectLocked(otherPage, false);
  await renameDiagram(otherPage, "Corner shop");
  await expect.poll(async () => (await storedDiagram(page)).name).toBe("Corner shop");
  await otherPage.context().close();
});

test("DM-12.3 a copy of a locked diagram on the server is not locked", async ({ page }) => {
  await storeOnlineShop(page);
  await setLockThroughApi(page.request, true);
  await openOnlineShop(page);
  await chooseFileMenuItem(page, "Make a copy");
  const dialog = page.getByRole("dialog", { name: "Make a copy" });
  await dialog.getByRole("button", { name: "Make a copy" }).click();
  await expect(page.getByTestId("editor-title")).toHaveText("Copy of Online shop");
  await expectLocked(page, false);
  const copyId = new URL(page.url()).pathname.split("/").at(-1)!;
  const { document } = await storedDocument(page, copyId);
  expect(lockedAndNamed(JSON.stringify(document)).isLocked).toBe(false);
  expect(await isStoredLocked(page)).toBe(true);
});

test("DM-12.5 whoever has the diagram open reads who locked and unlocked it, and edits again without a reload", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { ada, bea } = await openForAdaAndBea({ page, request, browser, origin: server.origin });
  await lockDiagram(ada.page);
  await expect(toastWith(bea.page, `${admin.name} locked this diagram.`)).toBeVisible();
  await expect(unlockButton(bea.page)).toBeVisible();
  await expectFileMenu(bea.page, { enabled: [/^Unlock diagram/], disabled: [/^Import/] });
  await expect(toastWith(ada.page, "locked this diagram.")).toHaveCount(0);

  await unlockButton(bea.page).click();
  await expect(toastWith(ada.page, `${member.name} unlocked this diagram.`)).toBeVisible();
  await expectLocked(ada.page, false);
  await expectLocked(bea.page, false);
  await renameDiagram(ada.page, "Corner shop");
  await expect(bea.page.getByTestId("editor-title")).toHaveText("Corner shop");
  await ada.page.context().close();
});

test("DM-12.5 another tab of the person who locked it reads it too", async ({
  page,
  browser,
  server,
}) => {
  await openOnlineShopFromServer(page);
  const otherPage = await pageInAnotherBrowser(browser, server.origin);
  await openOnlineShop(otherPage);
  await lockDiagram(page);
  await expect(toastWith(otherPage, `${admin.name} locked this diagram.`)).toBeVisible();
  await expect(toastWith(page, "locked this diagram.")).toHaveCount(0);
  await otherPage.context().close();
});

test("DM-12.8 on a locked diagram a discussion is written and a thread is put on the canvas", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await setLockThroughApi(page.request, true);
  await openWholeShop(page);
  await expectLocked(page, true);

  await openDiscussionsTab(page);
  await panelButton(page, "New discussion").click();
  await newDiscussionField(page).fill("Is this final?");
  await panelButton(page, "Send").click();
  await expect(messageShown(page, "Is this final?")).toBeVisible();

  await threadTool(page).click();
  await expect(threadTool(page)).toHaveAttribute("aria-pressed", "true");
  const spot = await screenPointOf(page, { x: 90, y: 130 });
  await page.mouse.click(spot.x, spot.y);
  await expect(newPin(page)).toBeVisible();
  await newThreadField(page).fill("Agreed by everybody.");
  await bubble(page).getByRole("button", { name: "Send" }).click();
  await expect(newPin(page)).toHaveCount(0);
  await expect(pins(page)).toHaveCount(1);
  expect(await storedCanvasThreads(page.request)).toHaveLength(1);

  await expect(lockMark(page)).toBeVisible();
  await expect(card(page, "users")).toBeVisible();
  // The lock was the last change of the diagram.
  expect((await storedDiagram(page)).revision).toBe(2);
});
