// Two tabs with one diagram of the browser (PG-19.6, PG-08.6): a tab that takes editing back with Edit
// here keeps what it had not saved, and its next Save merges what the other tab saved meanwhile.
import { expect, test, type Page } from "@playwright/test";

import { appOrigin, basePath } from "../../playwright.config";

import { readSavedDocumentText } from "./browser-storage";
import {
  blogId,
  openBlogFromTheList,
  renameDiagram,
  saveInBrowser,
  withoutFileSystemAccess,
} from "./diagram-files";
import { autosaveOffStorageState } from "./first-visit-answered";
import { conflictRows, dialogButton, mergeDialog, message, pressSave, theirs } from "./merge-pages";
import { chooseMenuItem, fileMenuButton, saveStatus } from "./saving-editor-pages";

const banner = (page: Page) => page.getByTestId("read-only-banner");
const editHere = (page: Page) => banner(page).getByRole("button", { name: "Edit here" }).click();
const title = (page: Page) => page.getByTestId("editor-title");

type SavedBlog = { name: string; schema: { tables: unknown[] } };
async function savedBlog(page: Page): Promise<{ name: string; tableCount: number }> {
  const { name, schema } = JSON.parse(
    (await readSavedDocumentText(page, blogId)) ?? "null",
  ) as SavedBlog;
  return { name, tableCount: schema.tables.length };
}

async function toggleAutosave(page: Page): Promise<void> {
  await fileMenuButton(page).click();
  await page.getByRole("menuitemcheckbox", { name: "Autosave" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
}

const addTable = (page: Page) => chooseMenuItem(page, "Edit", /^Add table/);

/**
 * The first tab has the blog, saved, and what `change` does to it, not saved; the second one has taken
 * the editing.
 */
async function openSecondTab(page: Page, change: (page: Page) => Promise<void>): Promise<Page> {
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page);
  await saveInBrowser(page);
  await change(page);
  const secondTab = await page.context().newPage();
  await withoutFileSystemAccess(secondTab);
  await secondTab.goto(`${basePath}/d/${blogId}`);
  await expect(title(secondTab)).toHaveText("Blog");
  await editHere(secondTab);
  await expect(banner(secondTab)).toBeHidden();
  await expect(banner(page)).toBeVisible();
  return secondTab;
}

test.describe("with Autosave off", () => {
  // Edits stay unsaved until the test saves (PG-17.2).
  test.use({ storageState: autosaveOffStorageState(appOrigin) });

  test("PG-19.6 a tab that takes editing back merges what the other tab saved, and no change is lost", async ({
    page,
  }) => {
    const secondTab = await openSecondTab(page, addTable);
    await renameDiagram(secondTab, "Second blog");
    await saveInBrowser(secondTab);
    expect(await savedBlog(secondTab)).toEqual({ name: "Second blog", tableCount: 2 });

    await page.bringToFront();
    await editHere(page);
    await expect(saveStatus(page)).toHaveText("Another tab changed this diagram.");
    await expect(title(page)).toHaveText("Blog");
    await pressSave(page);

    await expect(message(page, "from the other tab.")).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(title(page)).toHaveText("Second blog");
    await expect(saveStatus(page)).toHaveText(/^saved/);
    expect(await savedBlog(page)).toEqual({ name: "Second blog", tableCount: 3 });

    // The second tab has nothing unsaved, so it shows what was merged.
    await secondTab.bringToFront();
    await editHere(secondTab);
    await expect(banner(secondTab)).toBeHidden();
    await expect(saveStatus(secondTab)).toHaveText(/^saved/);
    await expect(secondTab.locator("[data-table-node]")).toHaveCount(3);
  });

  test("PG-19.6 what contradicts is asked about, in the words of another tab", async ({ page }) => {
    const secondTab = await openSecondTab(page, (firstTab) =>
      renameDiagram(firstTab, "First blog"),
    );
    await renameDiagram(secondTab, "Second blog");
    await saveInBrowser(secondTab);

    await page.bringToFront();
    await editHere(page);
    await saveStatus(page).click();
    const dialog = mergeDialog(page);
    await expect(dialog).toContainText("Another tab saved changes to this diagram.");
    await expect(dialogButton(dialog, "Open the other tab's version")).toBeVisible();
    await expect(conflictRows(page)).toHaveCount(1);
    await dialogButton(dialog, "Cancel").click();
    await expect(title(page)).toHaveText("First blog");
    expect((await savedBlog(page)).name).toBe("Second blog");

    await pressSave(page);
    await theirs(conflictRows(page).first()).check();
    await dialogButton(dialog, "Merge").click();
    await expect(title(page)).toHaveText("Second blog");
    await expect(saveStatus(page)).toHaveText(/^saved/);
  });

  test("PG-08.3 PG-19.6 a tab that lost editing and is loaded again offers what its draft has", async ({
    page,
  }) => {
    await openSecondTab(page, async (firstTab) => {
      await renameDiagram(firstTab, "First blog");
      // The draft is written about a second after the last change.
      await firstTab.waitForTimeout(1_500);
    });
    page.on("dialog", (question) => void question.accept());
    await page.reload();
    await expect(title(page)).toHaveText("Blog");
    await expect(page.getByTestId("recovery-offer")).toBeVisible();
  });
});

test("PG-19.6 PG-19.7 autosave never writes over what the other tab saved", async ({ page }) => {
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page);
  await saveInBrowser(page);
  const secondTab = await page.context().newPage();
  await withoutFileSystemAccess(secondTab);
  await secondTab.goto(`${basePath}/d/${blogId}`);
  await expect(banner(secondTab)).toBeVisible();
  // So that the first tab's edit is surely unsaved when the second one takes over.
  await toggleAutosave(page);
  await addTable(page);
  await expect(saveStatus(page)).toContainText("unsaved changes");
  await editHere(secondTab);
  await expect(banner(page)).toBeVisible();
  await renameDiagram(secondTab, "Second blog");
  await saveInBrowser(secondTab);

  await page.bringToFront();
  await editHere(page);
  await expect(saveStatus(page)).toHaveText("Another tab changed this diagram.");
  await toggleAutosave(page);
  await addTable(page);
  // Longer than autosave would wait.
  await page.waitForTimeout(2_000);
  expect(await savedBlog(page)).toEqual({ name: "Second blog", tableCount: 2 });
  await expect(saveStatus(page)).toHaveText("Another tab changed this diagram.");

  await pressSave(page);
  await expect(title(page)).toHaveText("Second blog");
  await expect.poll(() => savedBlog(page)).toEqual({ name: "Second blog", tableCount: 4 });
});
