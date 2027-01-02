// Locking and unlocking a diagram in the editor of the static build (DM-12.1, DM-12.3): it is saved at
// once, wherever it is kept, and read-only wherever it is opened. What still works is in
// diagram-lock-what-works.spec.ts, the design preview's half in diagram-lock-preview.spec.ts, and the
// playground's in tests/server/diagram-lock-playground.spec.ts.
import { expect, test, type Page } from "@playwright/test";

import { appOrigin, basePath } from "../../playwright.config";
import { readSavedDocumentText, setStorageFull } from "./browser-storage";
import { openSample, sides } from "./canvas-behavior-pages";
import {
  askFilePermissionAgain,
  chooseDeviceFile,
  filePermissionRequestCount,
  putDeviceFile,
  readDeviceFile,
  useDeviceFiles,
} from "./device-files";
import {
  blogFileText,
  blogId,
  downloadWithSaveAs,
  openBlogFromTheList,
  renameDiagram,
  saveAsDialog,
  saveInBrowser,
  withoutFileSystemAccess,
} from "./diagram-files";
import {
  expectFileMenu,
  lockAndReload,
  lockDiagram,
  lockedAndNamed,
  lockMark,
  topBar,
  unlockButton,
} from "./diagram-lock-pages";
import { autosaveOffStorageState } from "./first-visit-answered";
import { expectCanvasCannotBeEdited, expectCodeCannotBeTyped } from "./read-only-editor-pages";
import { fileMenuButton, openSavedShopEditor, saveStatus } from "./saving-editor-pages";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";

// Edits stay unsaved until the test saves or locks.
test.use({
  viewport: { width: 1600, height: 1000 },
  storageState: autosaveOffStorageState(appOrigin),
});

const diagramTitle = (page: Page) => page.getByTestId("editor-title");

/** Opens a file of the device from the list, which links the diagram to it. */
async function openLinkedFile(page: Page, fileText: string): Promise<void> {
  await page.goto(`${basePath}/`);
  await putDeviceFile(page, "blog.dbts.json", fileText);
  await chooseDeviceFile(page, "open", "blog.dbts.json");
  await page.getByRole("button", { name: "Open file" }).click();
  await expect(page).toHaveURL(new RegExp(`${basePath}/d/${blogId}$`));
  await expect(page.locator("[data-table-node]").first()).toBeVisible();
}

/** The linked file; null while it cannot be read, so that a poll asks again and does not end. */
const linkedFileNow = async (page: Page) => {
  const fileText = await readDeviceFile(page, "blog.dbts.json");
  return fileText === null ? null : lockedAndNamed(fileText);
};

for (const side of sides) {
  test(`DM-12.1 DM-12.3 the File menu and the mark beside the save status lock and unlock (${side})`, async ({
    page,
  }) => {
    await openSavedShopEditor(page, side);
    await expect(lockMark(page)).toHaveCount(0);
    const itemAfterSettings = async () => {
      await fileMenuButton(page).click();
      const items = page.getByRole("menuitem");
      const names = (await items.allInnerTexts()).map((name) => name.split("\n")[0]?.trim());
      await page.keyboard.press("Escape");
      await expect(page.getByRole("menu")).toHaveCount(0);
      return names[names.findIndex((name) => name?.startsWith("Diagram settings")) + 1];
    };
    expect(await itemAfterSettings()).toBe("Lock diagram");

    await lockDiagram(page);
    await expect(unlockButton(page)).toHaveText("Locked");
    await expect(unlockButton(page)).toHaveAttribute(
      "title",
      "This diagram is locked. Click to unlock it.",
    );
    expect(await itemAfterSettings()).toBe("Unlock diagram");

    await unlockButton(page).click();
    await expect(lockMark(page)).toHaveCount(0);
    await expect(topBar(page)).toBeFocused();
  });
}

test("DM-12.1 DM-12.3 a browser diagram is locked with its unsaved changes, and stays so after a reload", async ({
  page,
}) => {
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page);
  await saveInBrowser(page);
  await lockAndReload(page);
});

/** The online shop, saved in this browser and locked. */
async function openLockedShop(page: Page): Promise<void> {
  await openSample(page, "real");
  await saveInBrowser(page);
  await lockDiagram(page);
  await expect(unlockButton(page)).toBeVisible();
  // The message of the save lies over the canvas for a while.
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 15_000 });
}

test("DM-12.1 DM-12.3 a locked diagram is only looked at on the canvas", async ({ page }) => {
  await openLockedShop(page);
  await expectCanvasCannotBeEdited(page);
});

test("DM-12.1 DM-12.3 a locked diagram is only looked at in the code and the File menu, and axe finds nothing", async ({
  page,
}) => {
  await openLockedShop(page);
  await expectCodeCannotBeTyped(page);
  await expectFileMenu(page, {
    enabled: [/^Save as/, /^Export/, /^Make a copy/, /^Tag a version/, /^Version history/],
    disabled: [/^Save(?! as| to)/, /^Import/, /^Diagram settings/],
  });
  await expectNoAxeViolationsInBothThemes(page, "the editor with a locked diagram");
});

test("DM-12.4 undo waits while the diagram is locked, and works again after unlocking", async ({
  page,
}) => {
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page);
  await saveInBrowser(page);
  await renameDiagram(page, "Company blog");
  await lockDiagram(page);
  await expect(unlockButton(page)).toBeVisible();
  await page.keyboard.press("ControlOrMeta+z");

  // The command palette unlocks too.
  await page.keyboard.press("ControlOrMeta+k");
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await palette.getByRole("combobox").fill("unlock diagram");
  await page.keyboard.press("Enter");
  await expect(lockMark(page)).toHaveCount(0);
  await expect(diagramTitle(page)).toHaveText("Company blog");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(diagramTitle(page)).toHaveText("Blog");
});

test("DM-12.1 locking a diagram that was never saved asks where to save it", async ({ page }) => {
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page);
  await lockDiagram(page);
  await expect(saveAsDialog(page)).toBeVisible();
  await saveAsDialog(page).getByRole("button", { name: "Cancel" }).click();
  await expect(saveAsDialog(page)).toBeHidden();
  // Nothing is saved, the lock neither, and Save still can.
  await expect(unlockButton(page)).toBeVisible();
  expect(await readSavedDocumentText(page, blogId)).toBeNull();

  await saveInBrowser(page);
  expect(lockedAndNamed(await readSavedDocumentText(page, blogId)).isLocked).toBe(true);
  await page.reload();
  await expect(unlockButton(page)).toBeVisible();
});

test("DM-12.1 a lock that could not be saved stays on screen, and Save tries again", async ({
  page,
}) => {
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page);
  await saveInBrowser(page);
  await setStorageFull(page, true);
  await lockDiagram(page);
  await expect(unlockButton(page)).toBeVisible();
  // The message says it, while the save status of the static build keeps its words (SV-06.11).
  await expect(page.getByText("The diagram was not saved", { exact: true })).toBeVisible();
  await expect(saveStatus(page)).toHaveText("unsaved changes · in this browser");
  await setStorageFull(page, false);
  expect(lockedAndNamed(await readSavedDocumentText(page, blogId)).isLocked).toBe(false);

  await page.keyboard.press("ControlOrMeta+s");
  await expect(saveStatus(page)).toHaveText("saved now · in this browser");
  expect(lockedAndNamed(await readSavedDocumentText(page, blogId)).isLocked).toBe(true);
});

test("DM-12.1 DM-12.3 a linked file is locked on the click that allows writing it, and again after a reload", async ({
  page,
}) => {
  await askFilePermissionAgain(page);
  await useDeviceFiles(page);
  await openLinkedFile(page, blogFileText);
  await renameDiagram(page, "Company blog");
  expect(await filePermissionRequestCount(page)).toBe(0);

  await lockDiagram(page);
  await expect(unlockButton(page)).toBeVisible();
  await expect.poll(() => linkedFileNow(page)).toEqual({ isLocked: true, name: "Company blog" });
  expect(await filePermissionRequestCount(page)).toBe(1);

  await page.reload();
  await expect(unlockButton(page)).toBeVisible();
  await expect(page.getByTestId("linked-file")).toBeVisible();
  await expect(page.getByTestId("recovery-offer")).toHaveCount(0);
  await unlockButton(page).click();
  await expect(lockMark(page)).toHaveCount(0);
  await expect.poll(() => linkedFileNow(page)).toEqual({ isLocked: false, name: "Company blog" });
});

test("DM-12.3 a locked diagram's file is locked in another browser, which unlocks it with one click", async ({
  page,
  browser,
}) => {
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page);
  await saveInBrowser(page);
  await lockDiagram(page);
  await expect(unlockButton(page)).toBeVisible();
  const fileText = await downloadWithSaveAs(page);
  expect(lockedAndNamed(fileText).isLocked).toBe(true);

  const otherContext = await browser.newContext();
  const otherPage = await otherContext.newPage();
  await useDeviceFiles(otherPage);
  await openLinkedFile(otherPage, fileText);
  await expect(unlockButton(otherPage)).toHaveText("Locked");
  await expectFileMenu(otherPage, { enabled: [/^Export/], disabled: [/^Import/] });
  await unlockButton(otherPage).click();
  await expect(lockMark(otherPage)).toHaveCount(0);
  await expect.poll(async () => (await linkedFileNow(otherPage))?.isLocked).toBe(false);
  await renameDiagram(otherPage, "Company blog");
  await otherContext.close();
});
