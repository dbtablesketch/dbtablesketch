// Save on a linked file that changed elsewhere, where both sides changed the same thing (PG-19.3): what
// the dialog says of each conflict, and what every way out of it leaves behind.
import { expect, test, type Page } from "@playwright/test";

import { appOrigin } from "../../playwright.config";

import { hasRecoveryDraft, readSavedDocumentText } from "./browser-storage";
import { readDeviceFile, refuseFilePermission } from "./device-files";
import { blogFileText, blogId, renameDiagram } from "./diagram-files";
import { autosaveOffStorageState } from "./first-visit-answered";
import {
  blogAfter,
  blogFileName,
  changeBlogElsewhere,
  columnOf,
  commentAndNewColumn,
  conflictRow,
  conflictRows,
  dialogButton,
  mergeDialog,
  message,
  mine,
  openLinkedBlog,
  pressSave,
  readBlogFile,
  tabTo,
  theirs,
} from "./merge-pages";
import { saveStatus } from "./saving-editor-pages";

// Edits stay unsaved until the test saves.
test.use({
  viewport: { width: 1600, height: 1000 },
  storageState: autosaveOffStorageState(appOrigin),
});

/** Another name, and two changes that nobody else made. */
const changedText = blogAfter(commentAndNewColumn, { name: "Blog from elsewhere" });
const title = (page: Page) => page.getByTestId("editor-title");

/** Both sides have given the blog another name, and Save asks which one to keep. */
async function saveWithAConflict(page: Page): Promise<void> {
  await openLinkedBlog(page);
  await pressSave(page);
  await expect(message(page, `Saved to ${blogFileName}`)).toBeVisible();
  await renameDiagram(page, "Company blog");
  await changeBlogElsewhere(page, changedText);
  await pressSave(page);
  await expect(conflictRows(page)).toHaveCount(1);
}

/** Nothing was written, and what was changed here is still not saved. */
async function expectNothingMerged(page: Page): Promise<void> {
  await expect(mergeDialog(page)).toHaveCount(0);
  await expect(title(page)).toHaveText("Company blog");
  await expect(saveStatus(page)).toHaveText("unsaved changes");
  expect(await readDeviceFile(page, blogFileName)).toBe(changedText);
  expect(await readSavedDocumentText(page, blogId)).toBe(blogFileText);
  await expect(message(page, "Merged")).toHaveCount(0);
}

test("PG-19.3 a name changed on both sides is listed with the value before, mine and theirs", async ({
  page,
}) => {
  await saveWithAConflict(page);
  const row = conflictRow(page, "Company blog");
  await expect(row).toContainText("Diagram");
  await expect(row.locator("[data-conflict-before]")).toHaveText(/Before\s+Blog/);
  await expect(row.getByRole("radio", { name: "Mine Company blog" })).toBeChecked();
  await expect(row.getByRole("radio", { name: "Theirs Blog from elsewhere" })).toBeVisible();
  await expect(mergeDialog(page)).toContainText("2 other changes from the file are merged");
  await expect(saveStatus(page)).toHaveText("unsaved changes");

  await theirs(row).check();
  await dialogButton(mergeDialog(page), "Merge").click();
  await expect(mergeDialog(page)).toHaveCount(0);
  await expect(message(page, `Merged 2 changes from ${blogFileName}.`)).toBeVisible();
  await expect(title(page)).toHaveText("Blog from elsewhere");
  await expect(saveStatus(page)).toHaveText(/^saved/);
  const saved = await readBlogFile(page);
  expect(saved.name).toBe("Blog from elsewhere");
  expect(columnOf(saved, "posts", "title")).toBeDefined();
});

test("PG-19.3 Cancel and Escape leave the diagram, the file, the browser and the undo step", async ({
  page,
}) => {
  await saveWithAConflict(page);
  await theirs(conflictRow(page, "Company blog")).check();
  await dialogButton(mergeDialog(page), "Cancel").click();
  await expectNothingMerged(page);

  await pressSave(page);
  await expect(mine(conflictRow(page, "Company blog"))).toBeChecked();
  await page.keyboard.press("Escape");
  await expectNothingMerged(page);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(title(page)).toHaveText("Blog");
});

test("PG-19.3 the question answered by keyboard keeps my name and takes the rest", async ({
  page,
}) => {
  await saveWithAConflict(page);
  await tabTo(page, dialogButton(mergeDialog(page), "Merge"));
  await page.keyboard.press("Enter");
  await expect(message(page, `Merged 2 changes from ${blogFileName}.`)).toBeVisible();
  const saved = await readBlogFile(page);
  expect(saved.name).toBe("Company blog");
  expect(columnOf(saved, "users", "email").comment).toBe("To sign in with");
});

test("PG-19.3 a tab closed over the question loses nothing: the draft is offered, and Save asks again", async ({
  page,
}) => {
  await saveWithAConflict(page);
  await expect.poll(() => hasRecoveryDraft(page, blogId)).toBe(true);
  page.on("dialog", (dialog) => void dialog.accept());
  await page.reload();
  await expect(title(page)).toHaveText("Blog");
  expect(await readDeviceFile(page, blogFileName)).toBe(changedText);
  await page.getByRole("button", { name: "Restore changes" }).click();
  await expect(title(page)).toHaveText("Company blog");
  await pressSave(page);
  await expect(conflictRow(page, "Company blog")).toContainText("Blog from elsewhere");
});

test("PG-19.3 a file that changes again over the question is merged too, and nothing is asked twice", async ({
  page,
}) => {
  await saveWithAConflict(page);
  await changeBlogElsewhere(
    page,
    blogAfter(
      (blog) => {
        commentAndNewColumn(blog);
        columnOf(blog, "users", "id").comment = "Written later";
      },
      { name: "Blog from elsewhere" },
    ),
  );
  await dialogButton(mergeDialog(page), "Merge").click();
  await expect(message(page, `Merged 3 changes from ${blogFileName}.`)).toBeVisible();
  await expect(mergeDialog(page)).toHaveCount(0);
  const saved = await readBlogFile(page);
  expect(saved.name).toBe("Company blog");
  expect(columnOf(saved, "users", "id").comment).toBe("Written later");
});

test("PG-19.3 without the file's permission any more the browser has both sides, and it says so", async ({
  page,
}) => {
  await saveWithAConflict(page);
  await refuseFilePermission(page);
  await dialogButton(mergeDialog(page), "Merge").click();
  await expect(page.getByText("The browser was not allowed to change the file.")).toBeVisible();
  await expect(message(page, "Merged 2 changes")).toBeVisible();
  expect(await readDeviceFile(page, blogFileName)).toBe(changedText);
  const saved = JSON.parse((await readSavedDocumentText(page, blogId)) ?? "null");
  expect(saved.name).toBe("Company blog");
  expect(columnOf(saved, "posts", "title")).toBeDefined();
  await expect(saveStatus(page)).toContainText("unsaved changes");
});

test("PG-19.3 a table deleted in the file and changed here is one question, with what was done in it", async ({
  page,
}) => {
  // After the undo the title is a column that was deleted here.
  await openLinkedBlog(page);
  await changeBlogElsewhere(page, blogAfter(commentAndNewColumn));
  await pressSave(page);
  await expect(message(page, "Merged 2 changes")).toBeVisible();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(message(page, "Undone")).toBeVisible();
  await changeBlogElsewhere(
    page,
    blogAfter((blog) => {
      columnOf(blog, "users", "email").comment = "To sign in with";
      const [posts] = blog.schema.tables.splice(1, 1);
      blog.schema.relationships = [];
      delete blog.layout.tables[posts!.id];
    }),
  );
  await pressSave(page);
  const row = conflictRow(page, "posts");
  await expect(row).toContainText(
    "The file no longer has the table posts. You have 1 deleted column in it.",
  );
  await expect(row.getByRole("radio", { name: "Keep mine" })).toBeChecked();
  await row.getByRole("radio", { name: "Delete it too" }).check();
  await dialogButton(mergeDialog(page), "Merge").click();
  await expect(mergeDialog(page)).toHaveCount(0);
  await expect.poll(async () => (await readBlogFile(page)).schema.tables.length).toBe(1);
});

test("PG-19.8 the dialog's Overwrite and Open the file's version keep one side whole", async ({
  page,
}) => {
  await saveWithAConflict(page);
  await dialogButton(mergeDialog(page), "Overwrite").click();
  await expect(message(page, `Saved to ${blogFileName}`).first()).toBeVisible();
  await expect(mergeDialog(page)).toHaveCount(0);
  await expect.poll(async () => (await readBlogFile(page)).name).toBe("Company blog");
  expect(columnOf(await readBlogFile(page), "posts", "title")).toBeUndefined();

  await renameDiagram(page, "Team blog");
  await changeBlogElsewhere(page, changedText);
  await pressSave(page);
  await dialogButton(mergeDialog(page), "Open the file's version").click();
  await expect(message(page, `Opened the version of ${blogFileName} on disk`)).toBeVisible();
  await expect(title(page)).toHaveText("Blog from elsewhere");
  await expect(saveStatus(page)).toHaveText(/^saved/);
  expect(await readDeviceFile(page, blogFileName)).toBe(changedText);
});
