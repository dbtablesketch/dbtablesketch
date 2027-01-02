// Save on a linked file that changed elsewhere, where nothing contradicts (PG-19.2, PG-19.5): both sides
// are saved without a question, and the message shows what came in and takes it back.
import { expect, test } from "@playwright/test";

import { appOrigin, basePath } from "../../playwright.config";

import { renameDiagram } from "./diagram-files";
import { autosaveOffStorageState } from "./first-visit-answered";
import {
  blogAfter,
  changeBlogElsewhere,
  columnOf,
  commentAndNewColumn,
  mergeDialog,
  mergeWithoutAQuestion,
  message,
  oldChoice,
  openLinkedBlog,
  pressSave,
  readBlogFile,
  tableOf,
} from "./merge-pages";
import { chooseMenuItem, saveStatus } from "./saving-editor-pages";
import { confirmTag, tagDialog, tagDialogName } from "./version-pages";

// Edits stay unsaved until the test saves.
test.use({
  viewport: { width: 1600, height: 1000 },
  storageState: autosaveOffStorageState(appOrigin),
});

test("PG-19.2 PG-19.5 Save puts both sides into the file, View shows what came in, and one undo gives mine back", async ({
  page,
}) => {
  await openLinkedBlog(page);
  await mergeWithoutAQuestion(page);
});

test("PG-19.2 two fields of one column, a place, a color and the settings of the file come in too", async ({
  page,
}) => {
  await openLinkedBlog(page);
  await renameDiagram(page, "Company blog");
  const changedText = blogAfter((blog) => {
    columnOf(blog, "users", "email").comment = "To sign in with";
    columnOf(blog, "users", "email").nullable = !columnOf(blog, "users", "email").nullable;
    const posts = tableOf(blog, "posts");
    posts.color = "#0d9488";
    blog.layout.tables[posts.id]!.x += 320;
    blog.settings.comments_collapsed = true;
    blog.description = "What the company writes";
  });
  await changeBlogElsewhere(page, changedText);
  await pressSave(page);

  // Compare counts the column alone.
  await expect(message(page, "Merged 1 change from blog.dbts.json.")).toBeVisible();
  const [saved, changed] = [await readBlogFile(page), JSON.parse(changedText)];
  expect({ ...saved, meta: null }).toEqual({ ...changed, name: "Company blog", meta: null });
});

test("PG-19.5 Undo in the message takes the merge back, and the next step takes the message away", async ({
  page,
}) => {
  await openLinkedBlog(page);
  await renameDiagram(page, "Company blog");
  await changeBlogElsewhere(page, blogAfter(commentAndNewColumn));
  await pressSave(page);
  const merged = message(page, "Merged 2 changes");
  await merged.getByRole("button", { name: "Undo" }).click();
  await expect(message(page, "Undone: Merge changes from blog.dbts.json")).toBeVisible();
  await expect(merged).toHaveCount(0);

  // The file is as it was merged, so it takes mine without a question, and another merge can follow.
  await pressSave(page);
  await expect(message(page, "Saved to blog.dbts.json")).toBeVisible();
  expect(columnOf(await readBlogFile(page), "posts", "title")).toBeUndefined();
  await changeBlogElsewhere(page, blogAfter(commentAndNewColumn, { name: "Company blog" }));
  await pressSave(page);
  await expect(merged).toBeVisible();
  await renameDiagram(page, "Team blog");
  await expect(merged).toHaveCount(0);
});

test("PG-19.2 a file with another name and other looks alone says so, without View", async ({
  page,
}) => {
  await openLinkedBlog(page);
  await changeBlogElsewhere(
    page,
    blogAfter(() => undefined, { name: "Blog from elsewhere" }),
  );
  await pressSave(page);
  const merged = message(page, "Merged the name, settings, places or looks from blog.dbts.json.");
  await expect(merged).toBeVisible();
  await expect(merged.getByRole("button", { name: "Undo" })).toBeVisible();
  await expect(merged.getByRole("button", { name: "View" })).toHaveCount(0);
  await expect(page.getByTestId("editor-title")).toHaveText("Blog from elsewhere");
  await expect(mergeDialog(page)).toHaveCount(0);
  await expect(oldChoice(page)).toHaveCount(0);
});

test("PG-19.2 after a reload the file is merged from what the browser kept of it", async ({
  page,
}) => {
  await openLinkedBlog(page);
  await renameDiagram(page, "Company blog");
  await pressSave(page);
  await expect(message(page, "Saved to blog.dbts.json")).toBeVisible();
  await changeBlogElsewhere(page, blogAfter(commentAndNewColumn, { name: "Company blog" }));
  await page.reload();
  await expect(page.getByTestId("editor-title")).toHaveText("Company blog");
  await pressSave(page);
  await expect(message(page, "Merged 2 changes from blog.dbts.json.")).toBeVisible();
  await expect(saveStatus(page)).toHaveText(/^saved/);
});

test("PG-19.2 Tag a version and Save before leaving go on after the merge", async ({ page }) => {
  await openLinkedBlog(page);
  await renameDiagram(page, "Company blog");
  await changeBlogElsewhere(page, blogAfter(commentAndNewColumn));
  await chooseMenuItem(page, "File", /^Tag a version/);
  await tagDialogName(page).fill("Both sides");
  await confirmTag(page).click();
  await expect(tagDialog(page)).toHaveCount(0);
  await expect(message(page, "Merged 2 changes from blog.dbts.json.")).toBeVisible();

  await renameDiagram(page, "Team blog");
  await changeBlogElsewhere(
    page,
    blogAfter(
      (blog) => {
        commentAndNewColumn(blog);
        tableOf(blog, "posts").comment = "What is written";
      },
      { name: "Company blog" },
    ),
  );
  await chooseMenuItem(page, "File", /^Close/);
  await page.getByRole("dialog").getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(`${basePath}/`);
  const saved = await readBlogFile(page);
  expect(saved.name).toBe("Team blog");
  expect(tableOf(saved, "posts").comment).toBe("What is written");
});
