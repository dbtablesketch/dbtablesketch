// View > Read-only in the editor of the static build (DM-12.9): only this tab is read-only, nothing of it
// is written anywhere, and a reload ends it. The server's half is in tests/server/read-only-tab.spec.ts,
// the design preview's in diagram-lock-preview.spec.ts and the keyboard in diagram-lock-keyboard.spec.ts.
import { expect, test, type Page } from "@playwright/test";

import { appOrigin, basePath } from "../../playwright.config";
import { hasRecoveryDraft, readSavedDocumentText } from "./browser-storage";
import { openSample, sides } from "./canvas-behavior-pages";
import {
  blogId,
  dropFile,
  openBlogFromTheList,
  renameDiagram,
  saveInBrowser,
  shopSqlText,
  withoutFileSystemAccess,
} from "./diagram-files";
import {
  endReadOnlyButton,
  expectFileMenu,
  lockDiagram,
  lockedAndNamed,
  lockMark,
  readOnlyItem,
  readOnlyMark,
  switchTabReadOnly,
  topBar,
  unlockButton,
  viewMenuButton,
} from "./diagram-lock-pages";
import { onlineShopDiagram } from "./docs-pages";
import { autosaveOffStorageState } from "./first-visit-answered";
import { expectCanvasCannotBeEdited, expectCodeCannotBeTyped } from "./read-only-editor-pages";
import { openSavedShopEditor, saveStatus } from "./saving-editor-pages";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";
import { answerField, copyTaken, openTakeToAi } from "./take-to-ai-pages";
import { historyTab, openHistoryTab, tagButton, tagVersion, versionRow } from "./version-pages";

// Edits stay unsaved until the test saves.
test.use({
  viewport: { width: 1600, height: 1000 },
  storageState: autosaveOffStorageState(appOrigin),
});

const tabIsReadOnly = "This tab is read-only.";
const diagramTitle = (page: Page) => page.getByTestId("editor-title");

/** The blog, saved in this browser. */
async function openSavedBlog(page: Page): Promise<void> {
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page);
  await saveInBrowser(page);
}

const savedName = async (page: Page) =>
  lockedAndNamed(await readSavedDocumentText(page, blogId)).name;

for (const side of sides) {
  test(`DM-12.9 View > Read-only is a switch, and the mark beside the save status ends it (${side})`, async ({
    page,
  }) => {
    await openSavedShopEditor(page, side);
    await expect(readOnlyMark(page)).toHaveCount(0);
    await viewMenuButton(page).click();
    await expect(readOnlyItem(page)).not.toBeChecked();
    await readOnlyItem(page).click();
    await expect(readOnlyItem(page)).toBeChecked();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);

    await expect(endReadOnlyButton(page)).toHaveText("Read-only");
    await expect(endReadOnlyButton(page)).toHaveAttribute(
      "title",
      "Only this tab is read-only. Click to edit again.",
    );
    await expect(lockMark(page)).toHaveCount(0);
    await endReadOnlyButton(page).click();
    await expect(readOnlyMark(page)).toHaveCount(0);
    await expect(topBar(page)).toBeFocused();
  });
}

test("DM-12.9 both marks look in the editor as they do in the design preview", async ({ page }) => {
  const marksOn = async (side: (typeof sides)[number]) => {
    await openSavedShopEditor(page, side);
    await lockDiagram(page);
    await expect(unlockButton(page)).toBeVisible();
    await switchTabReadOnly(page);
    return Promise.all(
      [lockMark(page), readOnlyMark(page)].map((mark) =>
        mark.evaluate((element) => {
          const { width, height } = element.getBoundingClientRect();
          return { html: element.outerHTML, width, height };
        }),
      ),
    );
  };
  const previewMarks = await marksOn("preview");
  expect(await marksOn("real")).toEqual(previewMarks);
});

/**
 * The saved online shop in a read-only tab. Answers a check that nothing was written since and the
 * address is the same.
 */
async function openReadOnlyShop(page: Page): Promise<() => Promise<void>> {
  await openSample(page, "real");
  await saveInBrowser(page);
  const savedText = await readSavedDocumentText(page, onlineShopDiagram.id);
  const address = page.url();
  // The message of the save lies over the canvas for a while.
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 15_000 });

  await switchTabReadOnly(page);
  return async () => {
    expect(page.url()).toBe(address);
    expect(await readSavedDocumentText(page, onlineShopDiagram.id)).toBe(savedText);
    expect(await hasRecoveryDraft(page, onlineShopDiagram.id)).toBe(false);
  };
}

test("DM-12.9 the canvas of a read-only tab is only looked at, writes nothing, and a reload ends it", async ({
  page,
}) => {
  const expectNothingWritten = await openReadOnlyShop(page);
  await expectCanvasCannotBeEdited(page);
  await expectNothingWritten();

  await page.reload();
  await expect(diagramTitle(page)).toHaveText(onlineShopDiagram.name);
  await expect(readOnlyMark(page)).toHaveCount(0);
  await expect(page.getByTestId("recovery-offer")).toHaveCount(0);
  await renameDiagram(page, "Corner shop");
});

test("DM-12.9 the code and the File menu of a read-only tab only read, write nothing, and axe finds nothing", async ({
  page,
}) => {
  const expectNothingWritten = await openReadOnlyShop(page);
  await expectNoAxeViolationsInBothThemes(page, "the editor in a read-only tab");
  await expectCodeCannotBeTyped(page);
  await expectFileMenu(page, {
    enabled: [
      /^Save as/,
      /^Export/,
      /^Make a copy/,
      /^Tag a version/,
      /^Version history/,
      /^Lock diagram/,
    ],
    disabled: [/^Save(?! as| to)/, /^Import/, /^Diagram settings/],
  });
  await expectNothingWritten();
});

test("DM-12.9 what was not saved yet is saved from a read-only tab, and undo waits until it ends", async ({
  page,
}) => {
  await openSavedBlog(page);
  await renameDiagram(page, "Company blog");
  await switchTabReadOnly(page);
  await expect(saveStatus(page)).toContainText("unsaved changes");
  await page.keyboard.press("ControlOrMeta+z");
  await page.keyboard.press("ControlOrMeta+s");
  await expect(saveStatus(page)).toHaveText(/^saved/);
  expect(await savedName(page)).toBe("Company blog");
  await expect(readOnlyMark(page)).toBeVisible();

  await endReadOnlyButton(page).click();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(diagramTitle(page)).toHaveText("Blog");
});

test("DM-12.9 a locked diagram in a read-only tab has both marks, and each ends its own", async ({
  page,
}) => {
  await openSavedBlog(page);
  await switchTabReadOnly(page);
  await lockDiagram(page);
  await expect(unlockButton(page)).toBeVisible();
  await expect(readOnlyMark(page)).toBeVisible();

  await unlockButton(page).click();
  await expect(lockMark(page)).toHaveCount(0);
  await expect(readOnlyMark(page)).toBeVisible();
  await expectFileMenu(page, { enabled: [/^Lock diagram/], disabled: [/^Import/] });

  await lockDiagram(page);
  await endReadOnlyButton(page).click();
  await expect(readOnlyMark(page)).toHaveCount(0);
  await expect(unlockButton(page)).toBeVisible();
  await expectFileMenu(page, { enabled: [/^Unlock diagram/], disabled: [/^Import/] });
});

test("DM-12.9 a read-only tab says why it restores and imports nothing, and takes no answer", async ({
  page,
}) => {
  await openSavedBlog(page);
  await tagVersion(page, "First draft");
  await switchTabReadOnly(page);

  await openHistoryTab(page);
  await expect(historyTab(page).locator("[data-history-read-only]")).toHaveText(tabIsReadOnly);
  await expect(tagButton(page)).toBeEnabled();
  await versionRow(page, "First draft").press("Shift+F10");
  for (const name of ["Restore", "Delete version"]) {
    await expect(page.getByRole("menuitem", { name })).toHaveAttribute("aria-disabled", "true");
  }
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);

  await openTakeToAi(page);
  await expect(copyTaken(page)).toBeEnabled();
  await expect(answerField(page)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await dropFile(page, { name: "shop.sql", text: shopSqlText });
  await expect(
    page.locator("[data-sonner-toast]").filter({ hasText: tabIsReadOnly }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("DM-12.9 presenting and stopping leaves the tab read-only", async ({ page }) => {
  await openSavedBlog(page);
  await switchTabReadOnly(page);
  await page.getByRole("button", { name: "Present", exact: true }).click();
  const tools = page.getByRole("toolbar", { name: "Presentation tools" });
  await expect(tools).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tools).toHaveCount(0);
  await expect(readOnlyMark(page)).toBeVisible();
  await expectFileMenu(page, { enabled: [/^Export/], disabled: [/^Import/] });
});

test("DM-12.9 another tab goes on, and what it saved arrives in the read-only tab", async ({
  page,
  context,
}) => {
  await openSavedBlog(page);
  await switchTabReadOnly(page);

  const otherTab = await context.newPage();
  await otherTab.goto(`${basePath}/d/${blogId}`);
  await otherTab.getByRole("button", { name: "Edit here" }).click();
  // Said once the other tab's save was read again.
  await expect(otherTab.getByText(/^You are editing here now/)).toBeVisible();
  await expect(readOnlyMark(otherTab)).toHaveCount(0);
  await renameDiagram(otherTab, "Company blog");
  await saveInBrowser(otherTab);

  await page.getByRole("button", { name: "Edit here" }).click();
  await expect(diagramTitle(page)).toHaveText("Company blog");
  await expect(readOnlyMark(page)).toBeVisible();
  await expectFileMenu(page, { enabled: [/^Export/], disabled: [/^Diagram settings/] });
});
