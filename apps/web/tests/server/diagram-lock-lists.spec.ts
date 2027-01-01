// A locked diagram on the dashboard and in the playground's list (DM-12.8), against the real binary: its
// name cannot be changed there, with the reason in the menu, and everything beside the document works.
import { playgroundDiagrams } from "../e2e/browser-diagrams";
import { openBlogFromTheList, saveInBrowser, withoutFileSystemAccess } from "../e2e/diagram-files";
import {
  diagramIsLocked,
  expectRenameIsOff,
  lockDiagram,
  unlockButton,
} from "../e2e/diagram-lock-pages";
import { setUpThroughApi } from "./account-steps";
import {
  expectCardNames,
  openCardMenu,
  putInFolder,
  storeDiagram,
  storeFolder,
} from "./dashboard-pages";
import { setLockThroughApi } from "./diagram-lock-steps";
import { expect, test } from "./server-fixture";

test("DM-12.8 a locked diagram's card says why Edit is off, and its star, folder and Delete work", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  const diagramId = await storeDiagram(page.request, { name: "Orders" });
  await setLockThroughApi(page.request, true, diagramId);
  const folderId = await storeFolder(page.request, "Finished");
  await putInFolder(page.request, diagramId, folderId);

  await page.goto("/");
  await openCardMenu(page, diagramId);
  const edit = page.getByRole("menuitem", { name: /^Edit/ });
  await expect(edit).toHaveAttribute("aria-disabled", "true");
  await expect(edit).toContainText(diagramIsLocked);
  // The arrow keys reach it, and Enter does nothing.
  await page.keyboard.press("Home");
  for (let step = 0; step < 2; step += 1) {
    await page.keyboard.press("ArrowDown");
  }
  await expect(edit).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);

  const favorite = await page.request.put(`/api/diagrams/${diagramId}/favorite`);
  expect(favorite.ok()).toBe(true);

  // Unlocked, it is edited again after the next load.
  await setLockThroughApi(page.request, false, diagramId);
  await page.reload();
  await openCardMenu(page, diagramId);
  await expect(edit).not.toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Escape");
  await setLockThroughApi(page.request, true, diagramId);
  await page.reload();
  await openCardMenu(page, diagramId);
  await page.getByRole("menuitem", { name: "Delete" }).click();
  const question = page.getByRole("dialog", { name: 'Delete "Orders"?' });
  await question.getByRole("button", { name: "Delete" }).click();
  await expect(question).toHaveCount(0);
  await expectCardNames(page, []);
});

test("DM-12.8 a diagram that is locked while its card is on the page keeps its name", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  const diagramId = await storeDiagram(page.request, { name: "Orders" });
  await page.goto("/");
  await openCardMenu(page, diagramId);
  await page.getByRole("menuitem", { name: "Edit" }).click();
  const dialog = page.locator("[data-edit-diagram-dialog]");
  await dialog.locator("[data-edit-diagram-name]").fill("Old orders");
  await setLockThroughApi(page.request, true, diagramId);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.locator("[data-edit-diagram-problem]")).toBeVisible();
  await page.reload();
  await expectCardNames(page, ["Orders"]);
});

test("DM-12.8 on /draw a locked diagram is not renamed from the list", async ({
  page,
  request,
}) => {
  // The admin's cookie is the `request` fixture's own, so the page stays signed out.
  await setUpThroughApi(request);
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page, playgroundDiagrams);
  await saveInBrowser(page);
  await lockDiagram(page);
  await expect(unlockButton(page)).toBeVisible();
  await expectRenameIsOff(page, playgroundDiagrams);
});
