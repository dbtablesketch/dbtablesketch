// A diagram that is open in one tab and gets another name in the diagram list of a second one (#1556): the
// open tab's next Save merges the name as any change made elsewhere (PG-08.2, PG-19.3, PG-19.6).
import { expect, test, type Page } from "@playwright/test";

import { appOrigin } from "../../playwright.config";

import { staticBuildDiagrams } from "./browser-diagrams";
import { readSavedDocumentText } from "./browser-storage";
import {
  blogId,
  openBlogFromTheList,
  renameDiagram,
  saveInBrowser,
  withoutFileSystemAccess,
} from "./diagram-files";
import { autosaveOffStorageState } from "./first-visit-answered";
import { conflictRow, dialogButton, mergeDialog, message, pressSave, theirs } from "./merge-pages";
import { chooseMenuItem, saveStatus } from "./saving-editor-pages";

// Edits stay unsaved until the test saves (PG-17.2).
test.use({ storageState: autosaveOffStorageState(appOrigin) });

const title = (page: Page) => page.getByTestId("editor-title");

async function savedBlog(page: Page): Promise<{ name: string; tableCount: number }> {
  const { name, schema } = JSON.parse((await readSavedDocumentText(page, blogId)) ?? "null") as {
    name: string;
    schema: { tables: unknown[] };
  };
  return { name, tableCount: schema.tables.length };
}

test.beforeEach(async ({ page }) => {
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page);
  await saveInBrowser(page);
});

/** Renames the blog in the diagram list of a second tab. */
async function renameInTheList(page: Page, diagramName: string): Promise<void> {
  const listPage = await page.context().newPage();
  await listPage.goto(staticBuildDiagrams.listAddress);
  await listPage.getByRole("button", { name: "Actions for Blog" }).click();
  await listPage.getByRole("menuitem", { name: "Rename" }).click();
  const dialog = listPage.getByRole("dialog", { name: "Rename diagram" });
  await dialog.getByRole("textbox").fill(diagramName);
  await dialog.getByRole("button", { name: "Rename" }).click();
  await expect(dialog).toBeHidden();
  expect((await savedBlog(listPage)).name).toBe(diagramName);
  await listPage.close();
  await page.bringToFront();
}

test("PG-08.2 PG-19.6 a new name from the list and a change in the open tab are both saved", async ({
  page,
}) => {
  await renameInTheList(page, "Blog from the list");
  await chooseMenuItem(page, "Edit", /^Add table/);
  await pressSave(page);

  await expect(message(page, "from the other tab.")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(title(page)).toHaveText("Blog from the list");
  await expect(saveStatus(page)).toHaveText(/^saved/);
  expect(await savedBlog(page)).toEqual({ name: "Blog from the list", tableCount: 3 });
});

test("PG-08.2 PG-19.3 a name given in the list and in the open tab is asked about", async ({
  page,
}) => {
  await renameInTheList(page, "Blog from the list");
  await renameDiagram(page, "Company blog");
  await pressSave(page);

  const row = conflictRow(page, "Company blog");
  await expect(row.locator("[data-conflict-before]")).toHaveText(/Before\s+Blog/);
  await expect(row.getByRole("radio", { name: "Mine Company blog" })).toBeChecked();
  await theirs(row).check();
  await dialogButton(mergeDialog(page), "Merge").click();
  await expect(title(page)).toHaveText("Blog from the list");
  await expect.poll(async () => (await savedBlog(page)).name).toBe("Blog from the list");
});
