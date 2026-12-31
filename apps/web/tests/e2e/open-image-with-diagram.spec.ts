// An exported PNG or SVG opened as the diagram again (EX-13.4): from File > Open, the start page's
// Open file, a drop, and the Import dialog of an open diagram; an image that is refused changes
// nothing (EX-13.5); and an SVG is only read, never drawn (EX-13.6). On a server it is in
// `tests/server/open-image-with-diagram.spec.ts`.
import { expect, test, type Page } from "@playwright/test";

import { appOrigin, basePath } from "../../playwright.config";

import { clickHeader } from "./canvas-behavior-pages";
import { generateDiagram, openDiagramFile, waitForCanvas } from "./canvas-diagrams";
import { chooseDeviceFile, putDeviceFile, readDeviceFile, useDeviceFiles } from "./device-files";
import { dropBytes, openFromThisDevice, saveAsDialog } from "./diagram-files";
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
  exportScope,
  mediaTypeOf,
  noDiagramMessage,
  openedDiagramId,
  watchForDrawnImages,
  withAttacks,
  withoutIdAndTimes,
  type ImageFormatLabel,
  type ScopeLabel,
} from "./open-image-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

const plainSvg = '<svg xmlns="http://www.w3.org/2000/svg"><text>orders</text></svg>';

/** Four tables in two groups, open in the editor; the first table is selected. */
async function openShop(page: Page) {
  const shop = generateDiagram(4, { name: "Shop", groupSize: 2 });
  await openDiagramFile(page, shop);
  const { schema } = JSON.parse(shop.text) as { schema: { tables: { id: string }[] } };
  await clickHeader(page, schema.tables[0]!.id);
  return shop;
}

const startPageOpenButton = (page: Page) => () =>
  page.getByRole("button", { name: "Open file" }).click();

const imageDrop = (name: string, bytes: Buffer) => ({ name, bytes, mediaType: mediaTypeOf(name) });

const roundTrips: { formatLabel: ImageFormatLabel; scopeLabel: ScopeLabel; tableCount: number }[] =
  [
    { formatLabel: "PNG", scopeLabel: "Whole diagram", tableCount: 4 },
    { formatLabel: "SVG", scopeLabel: "Whole diagram", tableCount: 4 },
    { formatLabel: "PNG", scopeLabel: "Selected tables", tableCount: 1 },
    { formatLabel: "SVG", scopeLabel: "A group", tableCount: 2 },
  ];

for (const { formatLabel, scopeLabel, tableCount } of roundTrips) {
  test(`EX-13.4 the ${formatLabel} of "${scopeLabel}" opens from the start page as a new diagram that equals it`, async ({
    page,
  }) => {
    const shop = await openShop(page);
    const image = await exportScope(page, formatLabel, scopeLabel);
    const exported = await exportScope(page, "JSON", scopeLabel);

    await page.goto(`${basePath}/`);
    const name = `shop.${formatLabel.toLowerCase()}`;
    await chooseImage(page, startPageOpenButton(page), { name, bytes: image });
    await openedDiagramId(page, shop.id);
    await waitForCanvas(page);
    await expectTablesInStatusBar(page, tableCount);
    await expect(page.getByTestId("linked-file")).toHaveCount(0);
    await expect(page.getByTestId("saved-state")).toHaveText("not saved yet");
    const reopened = await exportScope(page, "JSON");
    expect(withoutIdAndTimes(reopened)).toEqual(withoutIdAndTimes(exported));
  });
}

test("EX-13.4 an image dropped on the start page opens as a new diagram", async ({ page }) => {
  const shop = await openShop(page);
  const image = await exportScope(page, "PNG");
  await page.goto(`${basePath}/`);
  await dropBytes(page, imageDrop("shop.png", image));
  await openedDiagramId(page, shop.id);
  await expect(page.getByTestId("editor-title")).toHaveText("Shop");
  await expectTablesInStatusBar(page, 4);
});

test("EX-13.4 File > Open links nothing to the image, and Save asks where", async ({ page }) => {
  const shop = await openShop(page);
  const image = (await exportScope(page, "SVG")).toString("utf8");

  // A second page, whose open window gives handles, as in Chrome and Edge.
  const devicePage = await page.context().newPage();
  await useDeviceFiles(devicePage);
  await devicePage.goto(`${basePath}/`);
  await putDeviceFile(devicePage, "shop.svg", image);
  await chooseDeviceFile(devicePage, "open", "shop.svg");
  await devicePage.getByRole("button", { name: "Open file" }).click();
  const firstId = await openedDiagramId(devicePage, shop.id);
  await expectTablesInStatusBar(devicePage, 4);

  // Again from the editor: another diagram each time.
  await openFromThisDevice(devicePage);
  await openedDiagramId(devicePage, firstId);
  await expectTablesInStatusBar(devicePage, 4);
  await expect(devicePage.getByTestId("linked-file")).toHaveCount(0);
  await devicePage.keyboard.press("ControlOrMeta+s");
  await expect(saveAsDialog(devicePage)).toBeVisible();
  await expect(saveAsDialog(devicePage)).not.toContainText(".svg");
  expect(await readDeviceFile(devicePage, "shop.svg")).toBe(image);
});

test("EX-13.4 dropped on an open diagram an image goes to the Import dialog, as a diagram file does", async ({
  page,
}) => {
  await openShop(page);
  const image = await exportScope(page, "PNG");
  await dropBytes(page, imageDrop("shop.png", image));
  const dialog = importDialog(page);
  await showReview(dialog);
  // Nothing is asked for and nothing changes before Import.
  await expectTablesInStatusBar(page, 4);
  await importButton(dialog).click();
  await expect(dialog).toBeHidden();
  await expectTablesInStatusBar(page, 8);
});

test("EX-13.4 with Shift held a dropped image opens in a new tab", async ({ page }) => {
  const shop = await openShop(page);
  const image = await exportScope(page, "SVG");
  const opening = page.waitForEvent("popup");
  await dropBytes(page, imageDrop("shop.svg", image), { isShiftHeld: true });
  const newPage = await opening;
  await openedDiagramId(newPage, shop.id);
  await expect(newPage.getByTestId("editor-title")).toHaveText("Shop");
  await expect(newPage.getByTestId("saved-state")).toHaveText("not saved yet");
  await expect(importDialog(page)).toHaveCount(0);
});

test("EX-13.4 the Import dialog's own file picker takes an image", async ({ page }) => {
  await openShop(page);
  const image = await exportScope(page, "SVG", "A group");
  await page.keyboard.press("ControlOrMeta+i");
  const dialog = importDialog(page);
  await dialog.getByText("Upload a file", { exact: true }).click();
  const openChooser = () => dialog.getByRole("button", { name: "Choose file" }).click();
  await chooseImage(page, openChooser, { name: "orders.svg", bytes: Buffer.from(plainSvg) });
  await expect(dialog.locator("[data-import-problem]")).toHaveText(noDiagramMessage);
  await expect(nextButton(dialog)).toBeDisabled();
  await chooseUploadedFile(page, dialog, { name: "shop.svg", content: image });
  await nextButton(dialog).click();
  await showReview(dialog);
  await expect(dialog.locator("[data-import-counts]")).toContainText("2 tables");
});

test("EX-13.5 an image without a diagram says so, and nothing opens", async ({ page }) => {
  await openShop(page);
  const addressBefore = page.url();
  await dropBytes(page, imageDrop("orders.svg", Buffer.from(plainSvg)));
  await expect(page.getByText(noDiagramMessage)).toBeVisible();
  await expect(importDialog(page)).toHaveCount(0);
  await expectTablesInStatusBar(page, 4);
  expect(page.url()).toBe(addressBefore);

  await page.goto(`${basePath}/`);
  const image = { name: "orders.svg", bytes: Buffer.from(plainSvg) };
  await chooseImage(page, startPageOpenButton(page), image);
  await expect(page.getByText(noDiagramMessage)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`${basePath}/$`));
  expect(page.context().pages()).toHaveLength(1);
});

test("EX-13.6 an SVG with a script, an onload, an outside image and a growing entity is only read", async ({
  page,
}) => {
  await openShop(page);
  const image = await exportScope(page, "SVG");

  const watchedPage = await page.context().newPage();
  const watched = await watchForDrawnImages(watchedPage, appOrigin);
  await watchedPage.goto(`${basePath}/`);
  // The first image loads the reader, which is no part of the second that is allowed.
  await dropBytes(watchedPage, imageDrop("first.svg", Buffer.from("<svg>")));
  await expect(watchedPage.getByText("This image is not complete")).toBeVisible();

  await dropBytes(watchedPage, imageDrop("without.svg", withAttacks(plainSvg)));
  await expect(watchedPage.getByText(noDiagramMessage)).toBeVisible({ timeout: 1000 });
  await watched.expectNothingDrawn();

  await dropBytes(watchedPage, imageDrop("with.svg", withAttacks(image.toString("utf8"))));
  await expect(watchedPage.getByTestId("editor-title")).toHaveText("Shop");
  await waitForCanvas(watchedPage);
  await watched.expectNothingDrawn();

  // On an open diagram the Import dialog opens as soon as the image is read.
  await dropBytes(watchedPage, imageDrop("with.svg", withAttacks(image.toString("utf8"))));
  await expect(importDialog(watchedPage)).toBeVisible({ timeout: 1000 });
  await showReview(importDialog(watchedPage));
  await watched.expectNothingDrawn();
});
