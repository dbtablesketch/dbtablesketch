// Autosave beside a linked file that changed elsewhere (PG-19.7): it merges nothing, and the save status
// says so until a click on it, or Save, merges.
import { expect, test } from "@playwright/test";

import { readSavedDocumentText } from "./browser-storage";
import { readDeviceFile } from "./device-files";
import { blogId, renameDiagram } from "./diagram-files";
import {
  blogAfter,
  blogFileName,
  changeBlogElsewhere,
  columnOf,
  commentAndNewColumn,
  message,
  openLinkedBlog,
  pressSave,
  readBlogFile,
} from "./merge-pages";
import { saveStatus } from "./saving-editor-pages";

const fileChanged = "The file changed elsewhere.";

test("PG-19.7 autosave leaves the changed file alone and the status says so, over edits and a reload, until a click merges", async ({
  page,
}) => {
  await openLinkedBlog(page);
  await pressSave(page);
  await expect(message(page, `Saved to ${blogFileName}`)).toBeVisible();
  const changedText = blogAfter(commentAndNewColumn);
  await changeBlogElsewhere(page, changedText);

  for (const diagramName of ["Company blog", "Team blog"]) {
    await renameDiagram(page, diagramName);
    await expect
      .poll(async () => JSON.parse((await readSavedDocumentText(page, blogId)) ?? "{}").name, {
        timeout: 10_000,
      })
      .toBe(diagramName);
    await expect(saveStatus(page)).toHaveText(fileChanged);
  }
  await expect(saveStatus(page)).toHaveAttribute("title", "Merge the changes and save");
  await expect(message(page, "changed on disk")).toHaveCount(0);
  expect(await readDeviceFile(page, blogFileName)).toBe(changedText);

  page.on("dialog", (question) => void question.accept());
  await page.reload();
  await expect(page.getByTestId("editor-title")).toHaveText("Team blog");
  await expect(saveStatus(page)).toHaveText(fileChanged);
  const notice = message(page, "changed on disk");
  await expect(notice.getByRole("button", { name: "Merge" })).toBeVisible();

  await saveStatus(page).click();
  await expect(message(page, `Merged 2 changes from ${blogFileName}.`)).toBeVisible();
  await expect(notice).toHaveCount(0);
  await expect(saveStatus(page)).toHaveText(/^saved/);
  const merged = await readBlogFile(page);
  expect(merged.name).toBe("Team blog");
  expect(columnOf(merged, "posts", "title")).toBeDefined();
});
