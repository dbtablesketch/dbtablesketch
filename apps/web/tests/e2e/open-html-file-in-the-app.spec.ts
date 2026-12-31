// A diagram's HTML file opened in the app itself (EX-14.5): from the start page's Open file, File >
// Open, a drop, and the Import dialog of an open diagram. It is only read, never drawn, and another
// HTML file changes nothing. Opened from the disk it is in `open-html-file.spec.ts`, and on a server in
// `tests/server/open-html-file.spec.ts`.
import { expect, test, type Page } from "@playwright/test";

import { appOrigin, basePath } from "../../playwright.config";

import { generateDiagram, openDiagramFile, waitForCanvas } from "./canvas-diagrams";
import { chooseDeviceFile, putDeviceFile, readDeviceFile, useDeviceFiles } from "./device-files";
import { dropBytes, openFromThisDevice, saveAsDialog } from "./diagram-files";
import {
  exportAs,
  noDiagramInHtmlMessage,
  otherHtmlFile,
  withPageAttacks,
} from "./html-file-pages";
import {
  chooseUploadedFile,
  expectTablesInStatusBar,
  importButton,
  importDialog,
  nextButton,
  showReview,
} from "./import-dialog-pages";
import {
  chooseImage,
  mediaTypeOf,
  openedDiagramId,
  watchForDrawnImages,
  withoutIdAndTimes,
} from "./open-image-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

const htmlDrop = (name: string, bytes: Buffer) => ({ name, bytes, mediaType: mediaTypeOf(name) });

const startPageOpenButton = (page: Page) => () =>
  page.getByRole("button", { name: "Open file" }).click();

/** Three tables with a group and notes, open in the editor. */
async function openShop(page: Page) {
  const shop = generateDiagram(3, { name: "Shop", groupSize: 2, noteEvery: 1 });
  await openDiagramFile(page, shop);
  return shop;
}

test("EX-14.5 a file too large for a link opens from the start page as a new diagram that equals the exported one", async ({
  page,
}) => {
  const largeShop = generateDiagram(2000, { name: "Large shop" });
  await openDiagramFile(page, largeShop);
  const html = await exportAs(page, "HTML file");
  expect(html.toString("utf8")).toContain("This diagram is too large to open with one click.");
  const exported = await exportAs(page, "JSON");

  await page.goto(`${basePath}/`);
  await chooseImage(page, startPageOpenButton(page), {
    name: "large-shop.dbts.html",
    bytes: html,
  });
  await openedDiagramId(page, largeShop.id);
  await waitForCanvas(page);
  await expectTablesInStatusBar(page, 2000);
  await expect(page.getByTestId("linked-file")).toHaveCount(0);
  await expect(page.getByTestId("saved-state")).toHaveText("not saved yet");
  const reopened = await exportAs(page, "JSON");
  // Compared as one value: a difference in texts this long would print for minutes.
  const isEqual =
    JSON.stringify(withoutIdAndTimes(reopened)) === JSON.stringify(withoutIdAndTimes(exported));
  expect(isEqual).toBe(true);
});

test("EX-14.5 dropped on the start page the file opens as a new diagram", async ({ page }) => {
  const shop = await openShop(page);
  const html = await exportAs(page, "HTML file");
  const exported = await exportAs(page, "JSON");
  await page.goto(`${basePath}/`);
  await expect(page.getByText("or an image or HTML file exported with its diagram")).toBeVisible();
  await dropBytes(page, htmlDrop("shop.dbts.html", html));
  await openedDiagramId(page, shop.id);
  await waitForCanvas(page);
  await expect(page.getByTestId("editor-title")).toHaveText("Shop");
  await expectTablesInStatusBar(page, 3);
  expect(withoutIdAndTimes(await exportAs(page, "JSON"))).toEqual(withoutIdAndTimes(exported));
});

test("EX-14.5 File > Open links nothing to the file, and Save asks where", async ({ page }) => {
  const shop = await openShop(page);
  const html = (await exportAs(page, "HTML file")).toString("utf8");

  // A second page, whose open window gives handles, as in Chrome and Edge.
  const devicePage = await page.context().newPage();
  await useDeviceFiles(devicePage);
  await devicePage.goto(`${basePath}/`);
  await putDeviceFile(devicePage, "shop.dbts.html", html);
  await chooseDeviceFile(devicePage, "open", "shop.dbts.html");
  await devicePage.getByRole("button", { name: "Open file" }).click();
  const firstId = await openedDiagramId(devicePage, shop.id);
  await expectTablesInStatusBar(devicePage, 3);

  // Again from the editor: another diagram each time.
  await openFromThisDevice(devicePage);
  await openedDiagramId(devicePage, firstId);
  await expectTablesInStatusBar(devicePage, 3);
  await expect(devicePage.getByTestId("linked-file")).toHaveCount(0);
  await devicePage.keyboard.press("ControlOrMeta+s");
  await expect(saveAsDialog(devicePage)).toBeVisible();
  expect(await readDeviceFile(devicePage, "shop.dbts.html")).toBe(html);
});

test("EX-14.5 dropped on an open diagram the file goes to the Import dialog, whose file picker takes it too", async ({
  page,
}) => {
  await openShop(page);
  const html = await exportAs(page, "HTML file");
  await dropBytes(page, htmlDrop("shop.dbts.html", html));
  const dialog = importDialog(page);
  await showReview(dialog);
  // Nothing changes before Import.
  await expectTablesInStatusBar(page, 3);
  await importButton(dialog).click();
  await expect(dialog).toBeHidden();
  await expectTablesInStatusBar(page, 6);

  await page.keyboard.press("ControlOrMeta+i");
  await dialog.getByText("Upload a file", { exact: true }).click();
  const openChooser = () => dialog.getByRole("button", { name: "Choose file" }).click();
  await chooseImage(page, openChooser, { name: "orders.html", bytes: otherHtmlFile });
  await expect(dialog.locator("[data-import-problem]")).toHaveText(noDiagramInHtmlMessage);
  await expect(nextButton(dialog)).toBeDisabled();
  await chooseUploadedFile(page, dialog, { name: "shop.dbts.html", content: html });
  await nextButton(dialog).click();
  await showReview(dialog);
  await expect(dialog.locator("[data-import-counts]")).toContainText("3 tables");
});

test("EX-14.5 with Shift held a dropped file opens in a new tab", async ({ page }) => {
  const shop = await openShop(page);
  const html = await exportAs(page, "HTML file");
  const opening = page.waitForEvent("popup");
  await dropBytes(page, htmlDrop("shop.dbts.html", html), { isShiftHeld: true });
  const newPage = await opening;
  await openedDiagramId(newPage, shop.id);
  await expect(newPage.getByTestId("editor-title")).toHaveText("Shop");
  await expect(importDialog(page)).toHaveCount(0);
});

test("EX-14.5 another HTML file says that it holds no diagram, and nothing opens", async ({
  page,
}) => {
  await openShop(page);
  const addressBefore = page.url();
  await dropBytes(page, htmlDrop("orders.html", otherHtmlFile));
  await expect(page.getByText(noDiagramInHtmlMessage)).toBeVisible();
  await expect(importDialog(page)).toHaveCount(0);
  await expectTablesInStatusBar(page, 3);
  expect(page.url()).toBe(addressBefore);

  await page.goto(`${basePath}/`);
  const file = { name: "orders.html", bytes: otherHtmlFile };
  await chooseImage(page, startPageOpenButton(page), file);
  await expect(page.getByText(noDiagramInHtmlMessage)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`${basePath}/$`));
});

test("EX-14.5 a file with a script, an outside image and a frame is only read", async ({
  page,
}) => {
  const shop = await openShop(page);
  const html = await exportAs(page, "HTML file");
  const watchedPage = await page.context().newPage();
  const watched = await watchForDrawnImages(watchedPage, appOrigin);
  await watchedPage.goto(`${basePath}/`);
  await dropBytes(watchedPage, htmlDrop("orders.html", withPageAttacks(otherHtmlFile)));
  await expect(watchedPage.getByText(noDiagramInHtmlMessage)).toBeVisible();
  await watched.expectNothingDrawn();

  const attacked = withPageAttacks(html);
  expect(attacked.length).toBeGreaterThan(html.length);
  await dropBytes(watchedPage, htmlDrop("shop.dbts.html", attacked));
  await openedDiagramId(watchedPage, shop.id);
  await waitForCanvas(watchedPage);
  await watched.expectNothingDrawn();
});
