// File > Lock diagram on a linked file that changed elsewhere (PG-19.8): it merges first and locks what
// came out, and with Cancel nothing is locked.
import { expect, test } from "@playwright/test";

import { appOrigin } from "../../playwright.config";

import { readDeviceFile } from "./device-files";
import { renameDiagram } from "./diagram-files";
import { lockDiagram, lockMark, unlockButton } from "./diagram-lock-pages";
import { autosaveOffStorageState } from "./first-visit-answered";
import {
  blogAfter,
  blogFileName,
  changeBlogElsewhere,
  columnOf,
  commentAndNewColumn,
  dialogButton,
  mergeDialog,
  message,
  openLinkedBlog,
  pressSave,
  readBlogFile,
} from "./merge-pages";
import { saveStatus } from "./saving-editor-pages";

// Edits stay unsaved until the test saves (PG-17.2).
test.use({ storageState: autosaveOffStorageState(appOrigin) });

test.beforeEach(async ({ page }) => {
  await openLinkedBlog(page);
  await pressSave(page);
  await expect(message(page, `Saved to ${blogFileName}`)).toBeVisible();
});

test("PG-19.8 Lock diagram merges the changed file first and locks the result", async ({
  page,
}) => {
  await renameDiagram(page, "Company blog");
  await changeBlogElsewhere(page, blogAfter(commentAndNewColumn));
  await lockDiagram(page);

  await expect(unlockButton(page)).toBeVisible();
  await expect(message(page, `Merged 2 changes from ${blogFileName}.`)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(saveStatus(page)).toHaveText(/^saved/);
  const saved = await readBlogFile(page);
  expect(saved.settings.locked).toBe(true);
  expect(saved.name).toBe("Company blog");
  expect(columnOf(saved, "posts", "title")).toBeDefined();
});

test("PG-19.8 with Cancel in the question nothing is locked", async ({ page }) => {
  await renameDiagram(page, "Company blog");
  const changedText = blogAfter((blog) => {
    blog.name = "Blog from elsewhere";
  });
  await changeBlogElsewhere(page, changedText);
  await lockDiagram(page);

  await dialogButton(mergeDialog(page), "Cancel").click();
  await expect(mergeDialog(page)).toHaveCount(0);
  await expect(lockMark(page)).toHaveCount(0);
  await expect(page.getByTestId("editor-title")).toHaveText("Company blog");
  expect(await readDeviceFile(page, blogFileName)).toBe(changedText);

  // The next try asks again, and Merge locks.
  await lockDiagram(page);
  await dialogButton(mergeDialog(page), "Merge").click();
  await expect(unlockButton(page)).toBeVisible();
  // The lock shows before the file is written.
  await expect(saveStatus(page)).toHaveText(/^saved/);
  const saved = await readBlogFile(page);
  expect([saved.name, saved.settings.locked]).toEqual(["Company blog", true]);
});
