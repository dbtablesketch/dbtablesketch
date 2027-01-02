// Steps of the tests of merging a linked file that changed elsewhere (PG-19), on the design preview, the
// static build and a server's playground.
import { expect, type Locator, type Page } from "@playwright/test";

import type { Diagram } from "@dbtablesketch/core-protocol";

import { browserDatabaseVersion, storeNames } from "../../src/lib/storage/browser-database.ts";

import { pressTab } from "./browser-abilities";
import { staticBuildDiagrams } from "./browser-diagrams";
import { readSavedDocumentText } from "./browser-storage";
import { chooseDeviceFile, putDeviceFile, readDeviceFile, useDeviceFiles } from "./device-files";
import { blogFileText, blogId, renameDiagram } from "./diagram-files";
import { saveStatus } from "./saving-editor-pages";
import { comparedCanvas, compareCounts, exitCompare, expectSides } from "./version-compare-pages";

export const mergeDialog = (page: Page) => page.getByRole("dialog", { name: "Merge changes" });
/** The question that stands where nothing can be merged (PG-09.7). */
export const oldChoice = (page: Page) =>
  page.getByRole("dialog", { name: "The file changed on disk" });
export const conflictRows = (page: Page) => mergeDialog(page).getByRole("listitem");
export const conflictRow = (page: Page, name: string) =>
  conflictRows(page).filter({ hasText: name });
export const mine = (scope: Locator) => scope.locator('input[value="mine"]');
export const theirs = (scope: Locator) => scope.locator('input[value="other"]');
export const dialogButton = (dialog: Locator, name: string) =>
  dialog.getByRole("button", { name, exact: true });
export const message = (page: Page, text: string) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });

export const blogFileName = "blog.dbts.json";
export const pressSave = (page: Page) => page.keyboard.press("ControlOrMeta+s");

/** Presses Tab until the element has the focus. */
export async function tabTo(page: Page, target: Locator): Promise<void> {
  await expect(async () => {
    await pressTab(page);
    await expect(target).toBeFocused({ timeout: 100 });
  }).toPass({ intervals: [0] });
}

/** The blog's file after a change in another program. */
export function blogAfter(
  change: (blog: Diagram) => void,
  otherFields: Record<string, unknown> = {},
): string {
  const blog = JSON.parse(blogFileText) as Diagram;
  change(blog);
  return `${JSON.stringify({ ...blog, ...otherFields }, null, 2)}\n`;
}

export const tableOf = (diagram: Diagram, tableName: string) =>
  diagram.schema.tables.find((table) => table.name === tableName)!;

export const columnOf = (diagram: Diagram, tableName: string, columnName: string) =>
  tableOf(diagram, tableName).columns.find((column) => column.name === columnName)!;

/** A comment on users.email and the new column posts.title, which compare counts as 2 changes. */
export function commentAndNewColumn(blog: Diagram): void {
  columnOf(blog, "users", "email").comment = "To sign in with";
  tableOf(blog, "posts").columns.push({
    ...structuredClone(columnOf(blog, "users", "email")),
    id: "01a2291d-7571-7139-b877-57b368dd6300",
    name: "title",
    comment: "",
  });
}

/** Opens blog.dbts.json from the device, which links it, and leaves it unsaved in the browser. */
export async function openLinkedBlog(
  page: Page,
  { diagrams = staticBuildDiagrams, fileText = blogFileText } = {},
): Promise<void> {
  await useDeviceFiles(page);
  await page.goto(diagrams.listAddress);
  await putDeviceFile(page, blogFileName, fileText);
  await chooseDeviceFile(page, "open", blogFileName);
  await page.getByRole("button", { name: "Open file" }).click();
  await expect(page.getByTestId("editor-title")).toHaveText("Blog");
}

export const changeBlogElsewhere = (page: Page, fileText: string) =>
  putDeviceFile(page, blogFileName, fileText);

export async function readBlogFile(page: Page): Promise<Diagram> {
  return JSON.parse((await readDeviceFile(page, blogFileName)) ?? "null") as Diagram;
}

/** As for a link from before the browser kept what a file had: nothing can be merged (PG-19.1). */
export async function forgetLinkedFileBase(page: Page): Promise<void> {
  await page.evaluate(
    async ({ databaseName, databaseVersion, storeName, diagramId }) => {
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(databaseName, databaseVersion);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const transaction = database.transaction(storeName, "readwrite");
      transaction.objectStore(storeName).delete(diagramId);
      await new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
      });
      database.close();
    },
    {
      databaseName: staticBuildDiagrams.databaseName,
      databaseVersion: browserDatabaseVersion,
      storeName: storeNames.linkedFileBases,
      diagramId: blogId,
    },
  );
}

/**
 * Save on a file with a comment and a column more, over a new name here (PG-19.2, PG-19.5): no question,
 * both sides in the file and in the browser, View, and an undo that gives mine back.
 */
export async function mergeWithoutAQuestion(
  page: Page,
  diagrams = staticBuildDiagrams,
): Promise<void> {
  await renameDiagram(page, "Company blog");
  await changeBlogElsewhere(page, blogAfter(commentAndNewColumn));
  await pressSave(page);

  const merged = message(page, `Merged 2 changes from ${blogFileName}.`);
  await expect(merged).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(message(page, "Saved to")).toHaveCount(0);
  await expect(saveStatus(page)).toHaveText(/^saved/);
  const saved = await readBlogFile(page);
  expect(saved.name).toBe("Company blog");
  expect(columnOf(saved, "users", "email").comment).toBe("To sign in with");
  expect(columnOf(saved, "posts", "title")).toBeDefined();
  expect(JSON.parse((await readSavedDocumentText(page, blogId, diagrams)) ?? "null")).toEqual(
    saved,
  );

  await merged.getByRole("button", { name: "View" }).click();
  await expectSides(page, "Your diagram before the merge", "the current diagram");
  await expect(comparedCanvas(page).locator("[data-table-node]").first()).toBeVisible();
  await expect(compareCounts(page)).toContainText("1 added");
  await expect(compareCounts(page)).toContainText("1 changed");
  await exitCompare(page).click();
  await expect(comparedCanvas(page)).toHaveCount(0);

  await page.keyboard.press("ControlOrMeta+z");
  await expect(message(page, `Undone: Merge changes from ${blogFileName}`)).toBeVisible();
  await expect(merged).toHaveCount(0);
  await expect(page.getByTestId("editor-title")).toHaveText("Company blog");
  await expect(saveStatus(page)).toHaveText("unsaved changes");
  // The file keeps both sides until the next save.
  expect(await readBlogFile(page)).toEqual(saved);
}
