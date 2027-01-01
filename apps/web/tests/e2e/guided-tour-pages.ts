// Steps on the guided tour's page (NV-10), for the static build and for a server.
import { expect, type Page } from "@playwright/test";

import { tableCount } from "./canvas-behavior-pages";
import { waitForCanvas } from "./canvas-diagrams";
import { chooseMenuItem, saveStatus } from "./saving-editor-pages";
import { tagVersion } from "./version-pages";

export const tourBubble = (page: Page) => page.locator("[data-tour-step]");
export const tourEnd = (page: Page) =>
  page.getByRole("dialog", { name: "Ready for your own diagram?" });
export const tourButton = (page: Page, name: string) =>
  tourBubble(page).getByRole("button", { name });

/** The tour's page with its example open and its first step shown. */
export async function expectTourPage(page: Page): Promise<void> {
  await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
  await expect(tourBubble(page).getByRole("heading")).toHaveText("The Tables list");
  await waitForCanvas(page);
  await expect(tableCount(page)).toContainText("18 tables");
}

/**
 * Everything this browser stores for the app, as text: local and session storage, and every database it
 * has. SvelteKit's own notes of a tab, such as its scroll positions, are left out.
 */
export function readEverythingStored(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const resultOf = <Result>(request: IDBRequest<Result>) =>
      new Promise<Result>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const databases: Record<string, unknown> = {};
    for (const { name = "" } of await indexedDB.databases()) {
      const database = await resultOf(indexedDB.open(name));
      for (const storeName of database.objectStoreNames) {
        const store = database.transaction(storeName).objectStore(storeName);
        const [keys, records] = await Promise.all([
          resultOf(store.getAllKeys()),
          resultOf(store.getAll()),
        ]);
        databases[`${name}/${storeName}`] = keys.map((key, position) => {
          const record: unknown = records[position];
          return [key, record instanceof ArrayBuffer ? new TextDecoder().decode(record) : record];
        });
      }
      database.close();
    }
    const session = Object.entries(sessionStorage).filter(([key]) => !key.startsWith("sveltekit:"));
    return JSON.stringify(
      {
        local: Object.entries(localStorage).sort(),
        session: session.sort(),
        databases: Object.entries(databases).sort(([first], [second]) => (first < second ? -1 : 1)),
      },
      null,
      2,
    );
  });
}

/** Adds a table, saves, tags a version, copies, changes what the editor remembers, undoes and exports. */
export async function workInTheTour(page: Page): Promise<void> {
  await chooseMenuItem(page, "Edit", /^Add table/);
  await expect(tableCount(page)).toContainText("19 tables");
  await chooseMenuItem(page, "File", /^Save(?! as)/);
  await expect(saveStatus(page)).toHaveText(/^saved/i);
  await tagVersion(page, "In the tour");
  await chooseMenuItem(page, "Edit", /^Select all/);
  await chooseMenuItem(page, "Edit", /^Copy/);
  const menuBar = page.getByRole("navigation", { name: "Menu" });
  await menuBar.getByRole("button", { name: "View" }).click();
  await page.getByRole("menuitemcheckbox", { name: /^Memory and performance/ }).click();
  await expect(page.getByRole("menu")).toHaveCount(0);

  await chooseMenuItem(page, "Edit", /^Undo/);
  await expect(tableCount(page)).toContainText("18 tables");

  await page.keyboard.press("ControlOrMeta+e");
  const exportDialog = page.getByRole("dialog", { name: "Export" });
  const downloading = page.waitForEvent("download");
  await exportDialog.getByRole("button", { name: "Download" }).click();
  await downloading;
  await expect(exportDialog).toHaveCount(0);
}

/** Takes every step to the end, and calls `atEachStep` at each one. */
export async function walkToTheEnd(page: Page, atEachStep: () => Promise<void>): Promise<void> {
  const count = await tourBubble(page)
    .getByText(/^\d+ of \d+$/)
    .textContent();
  const stepTotal = Number(count?.split(" ").at(-1));
  expect(stepTotal).toBeGreaterThan(1);
  for (let stepNumber = 1; stepNumber <= stepTotal; stepNumber++) {
    await expect(tourBubble(page)).toContainText(`${stepNumber} of ${stepTotal}`);
    await atEachStep();
    await tourButton(page, stepNumber === stepTotal ? "Finish" : "Next").click();
  }
  await expect(tourEnd(page)).toBeVisible();
}

/** Longer than a recovery draft, an autosave and a moved view wait before they are written. */
export const waitForLateWrites = (page: Page) => page.waitForTimeout(2500);
