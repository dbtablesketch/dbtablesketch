// Save on a linked file that changed elsewhere and cannot be merged (PG-19.8): the old choice with the
// reason, and nothing is written before it is answered.
import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { appOrigin } from "../../playwright.config";

import { readDeviceFile } from "./device-files";
import { blogId, renameDiagram } from "./diagram-files";
import { autosaveOffStorageState } from "./first-visit-answered";
import {
  blogAfter,
  blogFileName,
  changeBlogElsewhere,
  commentAndNewColumn,
  dialogButton,
  mergeDialog,
  message,
  oldChoice,
  openLinkedBlog,
  pressSave,
  tableOf,
} from "./merge-pages";
import { saveStatus } from "./saving-editor-pages";

// Edits stay unsaved until the test saves.
test.use({ storageState: autosaveOffStorageState(appOrigin) });

const newerBlogText = readFileSync(
  new URL(
    "../../../../packages/file-format/fixtures/newer/blog-version-10.dbts.json",
    import.meta.url,
  ),
  "utf8",
);
const unfinishedCode = "Table users {\n  id bigint [pk\n";
const title = (page: Page) => page.getByTestId("editor-title");

/** Saves over the changed file; the question is there, and nothing is changed by it. */
async function expectRefused(page: Page, changedText: string, words: string): Promise<void> {
  await renameDiagram(page, "Company blog");
  await changeBlogElsewhere(page, changedText);
  await pressSave(page);
  await expect(oldChoice(page)).toContainText(words);
  await expect(mergeDialog(page)).toHaveCount(0);
  await expect(dialogButton(oldChoice(page), "Open the file's version")).toBeVisible();
  await expect(saveStatus(page)).toHaveText("unsaved changes");
  expect(await readDeviceFile(page, blogFileName)).toBe(changedText);
}

for (const { name, changedText, words } of [
  {
    name: "another diagram",
    changedText: blogAfter(commentAndNewColumn, { id: "01a2291d-7571-713d-9fe5-38a9bf9a5100" }),
    words: "The file now holds another diagram",
  },
  {
    name: "a file of a newer app",
    changedText: newerBlogText,
    words: "saved by a newer version of the app",
  },
  { name: "a file that is no diagram", changedText: "{ half a", words: "cannot be read" },
  {
    name: "a file whose code has errors",
    changedText: blogAfter(commentAndNewColumn, { dbml_text: unfinishedCode }),
    words: "The code in the file has errors",
  },
]) {
  test(`PG-19.8 ${name} is not merged, and Overwrite keeps mine`, async ({ page }) => {
    await openLinkedBlog(page);
    await expectRefused(page, changedText, words);
    await page.keyboard.press("Escape");
    await expect(oldChoice(page)).toHaveCount(0);
    await expect(title(page)).toHaveText("Company blog");
    expect(await readDeviceFile(page, blogFileName)).toBe(changedText);

    await pressSave(page);
    await dialogButton(oldChoice(page), "Overwrite").click();
    await expect(message(page, `Saved to ${blogFileName}`)).toBeVisible();
    const saved = JSON.parse((await readDeviceFile(page, blogFileName)) ?? "null");
    expect(saved).toMatchObject({ id: blogId, name: "Company blog" });
    expect(tableOf(saved, "posts").columns).toHaveLength(2);
  });
}

test("PG-19.8 with errors in the code here, which could not take the changes, it says so", async ({
  page,
}) => {
  await openLinkedBlog(page, {
    fileText: blogAfter(() => undefined, { dbml_text: unfinishedCode }),
  });
  await expectRefused(
    page,
    blogAfter(commentAndNewColumn, { dbml_text: unfinishedCode }),
    "Your code has errors",
  );
});

test("PG-19.8 a locked file is not overwritten: Save as a copy keeps mine beside it", async ({
  page,
}) => {
  await openLinkedBlog(page);
  const lockedText = blogAfter((blog) => {
    commentAndNewColumn(blog);
    blog.settings.locked = true;
  });
  await expectRefused(page, lockedText, "The diagram in the file is locked");
  await expect(dialogButton(oldChoice(page), "Overwrite")).toHaveCount(0);
  await dialogButton(oldChoice(page), "Save as a copy").click();
  await expect(title(page)).toHaveText("Copy of Company blog");
  await expect(oldChoice(page)).toHaveCount(0);
  await expect(page).not.toHaveURL(new RegExp(`${blogId}$`));
  expect(await readDeviceFile(page, blogFileName)).toBe(lockedText);
});
