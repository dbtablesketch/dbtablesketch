// Steps on the guided tour's page (NV-10), for the static build and for a server.
import { expect, type Locator, type Page } from "@playwright/test";

import { tableCount } from "./canvas-behavior-pages";
import { waitForCanvas } from "./canvas-diagrams";
import { chooseMenuItem, saveStatus } from "./saving-editor-pages";
import { tagVersion } from "./version-pages";

export const tourBubble = (page: Page) => page.locator("[data-tour-step]");
export const tourEnd = (page: Page) =>
  page.getByRole("dialog", { name: "Ready for your own diagram?" });
export const tourLitArea = (page: Page) => page.locator("[data-tour-lit-area]");
export const tourButton = (page: Page, name: string) =>
  tourBubble(page).getByRole("button", { name });

/** The tour's offer on a start page (NV-10.1). */
export const tourCard = (page: Page) =>
  page.getByRole("region", { name: "New here? Take the tour" });

/** Notes from the page's first moment on whether the card was ever on it, also for a moment only. */
export async function watchForTourCard(page: Page): Promise<() => Promise<boolean>> {
  await page.addInitScript(() => {
    const noted = window as unknown as { hasShownTourCard: boolean };
    noted.hasShownTourCard = false;
    new MutationObserver(() => {
      noted.hasShownTourCard ||= document.querySelector("[data-tour-card]") !== null;
    }).observe(document, { subtree: true, childList: true });
  });
  return () =>
    page.evaluate(() => (window as unknown as { hasShownTourCard: boolean }).hasShownTourCard);
}

/** The card stands between the list and the templates, over nothing, and nothing opened by itself. */
export async function expectTourCardInItsPlace(page: Page, aboveIt: Locator): Promise<void> {
  await expect(tourCard(page)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const above = (await aboveIt.boundingBox())!;
  const card = (await tourCard(page).boundingBox())!;
  const templates = (await page.getByRole("heading", { name: "Templates" }).boundingBox())!;
  expect(card.y).toBeGreaterThanOrEqual(above.y + above.height);
  expect(templates.y).toBeGreaterThanOrEqual(card.y + card.height);
}

/** The steps in their order; the last one is only on a server. */
export const stepTitles = [
  "The Tables list",
  "The canvas",
  "A relationship",
  "The Inspector",
  "The same diagram as code",
  "Import a schema",
  "Export the diagram",
  "Issues",
  "Saving",
  "Share it",
];
/** What each step points at. */
export const stepStops = [
  "tables",
  "canvas",
  "relationship",
  "inspector",
  "code",
  "file-menu",
  "file-menu",
  "issues",
  "saving",
  "sharing",
];
/** On a screen without the save status, saving is in the File menu. */
export const stopShownAt = (stop: string, windowWidth: number) =>
  stop === "saving" && windowWidth < 1024 ? "file-menu" : stop;

/** How the lit area lies to the step's control and to the bubble, read in one go. */
export function measureStep(page: Page, stop: string) {
  return page.evaluate((stopName) => {
    const boxOf = (element: Element) => element.getBoundingClientRect();
    const doOverlap = (one: DOMRect, other: DOMRect) =>
      one.left <= other.right &&
      one.right >= other.left &&
      one.top <= other.bottom &&
      one.bottom >= other.top;
    const bubbleElement = document.querySelector("[data-tour-step]");
    const litElement = document.querySelector("[data-tour-lit-area]");
    if (!bubbleElement || !litElement) {
      return null;
    }
    const bubbleBox = boxOf(bubbleElement);
    const litBox = boxOf(litElement);
    const isControlLit = [...document.querySelectorAll(`[data-tour-stop="${stopName}"]`)]
      .map(boxOf)
      .filter((box) => box.width > 0 || box.height > 0)
      .some(
        (box) =>
          doOverlap(box, litBox) &&
          litBox.left <= Math.max(box.left, 0) + 1 &&
          litBox.top <= Math.max(box.top, 0) + 1,
      );
    return {
      isControlLit,
      isBubbleOverControl: doOverlap(bubbleBox, litBox),
      isBubbleInWindow:
        bubbleBox.left >= 0 &&
        bubbleBox.top >= 0 &&
        bubbleBox.right <= innerWidth &&
        bubbleBox.bottom <= innerHeight,
    };
  }, stop);
}

/**
 * Whether the middle of what is lit is the step's control, with no panel, dialog or banner over it. A line
 * takes no pointer of its own, so for a relationship it is the canvas.
 */
function isLitControlOnTop(page: Page, stop: string): Promise<boolean> {
  return page.evaluate(
    (stopName) => {
      const litBox = document.querySelector("[data-tour-lit-area]")?.getBoundingClientRect();
      if (!litBox) {
        return false;
      }
      const onTop = document.elementFromPoint(
        litBox.left + litBox.width / 2,
        litBox.top + litBox.height / 2,
      );
      return Boolean(onTop?.closest(`[data-tour-stop="${stopName}"]`));
    },
    stop === "relationship" ? "canvas" : stop,
  );
}

/** The step is shown, and its control is on the page, in view, and under neither the bubble nor a panel. */
export async function expectStepAtItsControl(
  page: Page,
  stepIndex: number,
  stepTotal: number,
): Promise<void> {
  const stop = stepStops[stepIndex] ?? "";
  const windowWidth = page.viewportSize()?.width ?? 0;
  const shownStop = stopShownAt(stop, windowWidth);
  const message = `the step "${stop}" (${stepIndex + 1}) at ${windowWidth} px`;
  await expect(tourBubble(page).getByRole("heading"), message).toHaveText(
    stepTitles[stepIndex] ?? "",
  );
  await expect(tourBubble(page), message).toContainText(`${stepIndex + 1} of ${stepTotal}`);
  await expect
    .poll(() => measureStep(page, shownStop), { message })
    .toEqual({ isControlLit: true, isBubbleOverControl: false, isBubbleInWindow: true });
  await expect.poll(() => isLitControlOnTop(page, shownStop), { message }).toBe(true);
}

/** The tour's page with its example open and its first step shown. */
export async function expectTourPage(page: Page): Promise<void> {
  await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
  await expect(tourBubble(page).getByRole("heading")).toHaveText("The Tables list");
  await waitForCanvas(page);
  await expect(tableCount(page)).toContainText("18 tables");
}

/**
 * Everything this browser stores for the app, as text: local and session storage, and every database it
 * has. Left out are SvelteKit's own notes of a tab, such as its scroll positions, and when this browser last
 * looked for a new version, which every page that opens writes (PG-18.4).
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
        local: Object.entries(localStorage)
          .filter(([key]) => key !== "dbtablesketch.looked-for-new-version")
          .sort(),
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
  // The menu stays open for another choice.
  await page.keyboard.press("Escape");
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
