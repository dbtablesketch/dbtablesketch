// What a linked file had when the app last read or wrote it (PG-19.1), which a merge with a file that
// changed elsewhere starts from: kept in browser storage beside the link, and gone with it.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import {
  browserDatabaseName,
  browserDatabaseVersion,
  storeNames,
} from "../../src/lib/storage/browser-database.ts";

import { chooseDeviceFile, putDeviceFile, readDeviceFile, useDeviceFiles } from "./device-files";
import { blogFileText, blogId, renameDiagram } from "./diagram-files";
import { chooseMenuItem, saveStatus } from "./saving-editor-pages";

/** The text that the browser keeps of the blog's linked file; null when it keeps none. */
async function readKeptFileText(page: Page): Promise<string | null> {
  return page.evaluate(
    async ({ databaseName, databaseVersion, storeName, diagramId }) => {
      const resultOf = <Result>(request: IDBRequest<Result>) =>
        new Promise<Result>((resolve, reject) => {
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
      const database = await resultOf(indexedDB.open(databaseName, databaseVersion));
      const store = database.transaction(storeName).objectStore(storeName);
      const base = (await resultOf(store.get(diagramId))) as { bytes: ArrayBuffer } | undefined;
      database.close();
      return base ? new TextDecoder().decode(base.bytes) : null;
    },
    {
      databaseName: browserDatabaseName,
      databaseVersion: browserDatabaseVersion,
      storeName: storeNames.linkedFileBases,
      diagramId: blogId,
    },
  );
}

test("PG-19.1 what was last in a linked file is kept over a reload, until Unlink file", async ({
  page,
}) => {
  await useDeviceFiles(page);
  await page.goto(`${basePath}/`);
  await putDeviceFile(page, "blog.dbts.json", blogFileText);
  await chooseDeviceFile(page, "open", "blog.dbts.json");
  await page.getByRole("button", { name: "Open file" }).click();
  await expect(page.getByTestId("editor-title")).toHaveText("Blog");
  await expect.poll(() => readKeptFileText(page)).toBe(blogFileText);

  await renameDiagram(page, "Company blog");
  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.getByText("Saved to blog.dbts.json")).toBeVisible();
  const savedText = await readDeviceFile(page, "blog.dbts.json");
  expect(savedText).toContain('"name": "Company blog"');
  await expect.poll(() => readKeptFileText(page)).toBe(savedText);

  await page.reload();
  await expect(page.getByTestId("editor-title")).toHaveText("Company blog");
  await expect(saveStatus(page)).toHaveText(/^saved/);
  // Somebody else's change of the file is not what this browser read last.
  await putDeviceFile(page, "blog.dbts.json", blogFileText);
  expect(await readKeptFileText(page)).toBe(savedText);

  await chooseMenuItem(page, "File", /^Unlink file/);
  await expect.poll(() => readKeptFileText(page)).toBeNull();
});
