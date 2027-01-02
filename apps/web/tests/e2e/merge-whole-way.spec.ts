// The whole way of a merge (PG-19): a file changed in a text editor and in the app is merged, the merge is
// undone and made again, and what was saved opens in another browser.
import { expect, test } from "@playwright/test";

import { appOrigin } from "../../playwright.config";

import { staticBuildDiagrams } from "./browser-diagrams";
import { readDeviceFile } from "./device-files";
import { renameDiagram, withoutFileSystemAccess } from "./diagram-files";
import { autosaveOffStorageState } from "./first-visit-answered";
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

// Edits stay unsaved until the test saves (PG-17.2).
test.use({
  viewport: { width: 1600, height: 1000 },
  storageState: autosaveOffStorageState(appOrigin),
});

test("PG-19.2 PG-19.5 a merged file is undone, saved, merged again and opened in another browser", async ({
  page,
  browser,
}, testInfo) => {
  await openLinkedBlog(page);
  await pressSave(page);
  await expect(message(page, `Saved to ${blogFileName}`)).toBeVisible();
  await renameDiagram(page, "Company blog");
  await changeBlogElsewhere(page, blogAfter(commentAndNewColumn));
  await pressSave(page);
  await expect(message(page, `Merged 2 changes from ${blogFileName}.`)).toBeVisible();
  const merged = await readBlogFile(page);
  expect(merged.name).toBe("Company blog");
  expect(columnOf(merged, "posts", "title")).toBeDefined();

  // Without the merge the file has mine alone.
  await page.keyboard.press("ControlOrMeta+z");
  await expect(saveStatus(page)).toHaveText("unsaved changes");
  await pressSave(page);
  await expect
    .poll(async () => columnOf(await readBlogFile(page), "posts", "title"))
    .toBeUndefined();
  expect((await readBlogFile(page)).name).toBe("Company blog");

  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect(saveStatus(page)).toHaveText("unsaved changes");
  await pressSave(page);
  await expect.poll(async () => columnOf(await readBlogFile(page), "posts", "title")).toBeDefined();
  await expect(saveStatus(page)).toHaveText(/^saved/);
  expect({ ...(await readBlogFile(page)), meta: null }).toEqual({ ...merged, meta: null });

  const fileText = (await readDeviceFile(page, blogFileName))!;
  const otherBrowser = await browser.newContext({
    baseURL: testInfo.project.use.baseURL,
    viewport: { width: 1600, height: 1000 },
    storageState: autosaveOffStorageState(appOrigin),
  });
  try {
    const otherPage = await otherBrowser.newPage();
    await withoutFileSystemAccess(otherPage);
    await otherPage.goto(staticBuildDiagrams.listAddress);
    const chooser = otherPage.waitForEvent("filechooser");
    await otherPage.getByRole("button", { name: "Open file" }).click();
    await (
      await chooser
    ).setFiles({
      name: blogFileName,
      mimeType: "application/json",
      buffer: Buffer.from(fileText),
    });
    await expect(otherPage.getByTestId("editor-title")).toHaveText("Company blog");
    const tables = otherPage.locator("[data-table-node]");
    await expect(tables).toHaveCount(2);
    await expect(tables.filter({ hasText: "title" })).toHaveCount(1);
  } finally {
    await otherBrowser.close();
  }
});
