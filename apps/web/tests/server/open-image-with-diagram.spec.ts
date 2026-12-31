// An exported PNG or SVG opened as the diagram again on the server build (EX-13.4): Open a file in
// the launchpad, a drop on the start page, and Open file; an image without a diagram creates nothing
// (EX-13.5), and an SVG is only read (EX-13.6).
import type { Page } from "@playwright/test";

import { dropBytes } from "../e2e/diagram-files";
import {
  chooseImage,
  exportScope,
  mediaTypeOf,
  noDiagramMessage,
  openedDiagramId,
  watchForDrawnImages,
  withAttacks,
  withoutIdAndTimes,
} from "../e2e/open-image-pages";
import { onlineShopId, openOnlineShopFromServer, storedDocument } from "./diagram-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const plainSvg = '<svg xmlns="http://www.w3.org/2000/svg"><text>orders</text></svg>';

const launchpadOf = (page: Page) => page.getByRole("dialog", { name: "New diagram" });

const imageDrop = (name: string, bytes: Buffer) => ({ name, bytes, mediaType: mediaTypeOf(name) });

async function idsOnServer(page: Page): Promise<string[]> {
  const list = await page.request.get("/api/diagrams");
  return ((await list.json()) as { id: string }[]).map(({ id }) => id);
}

/** Creates the launchpad's diagram and returns its id, once its editor is open. */
async function createFromLaunchpad(page: Page): Promise<string> {
  await launchpadOf(page).getByRole("button", { name: "Create" }).click();
  const diagramId = await openedDiagramId(page, onlineShopId);
  await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
  return diagramId;
}

test("EX-13.4 Open a file takes a PNG and creates a new diagram that equals the exported one", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  const image = await exportScope(page, "PNG");
  const exported = await exportScope(page, "JSON");
  await page.goto("/?new");
  const launchpad = launchpadOf(page);
  await launchpad.getByRole("radio", { name: "Open a file" }).check();
  const fileInput = launchpad.locator("[data-launchpad-file-input]");
  await fileInput.setInputFiles({
    name: "orders.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(plainSvg),
  });
  await expect(launchpad.getByRole("alert")).toContainText(noDiagramMessage);
  await expect(launchpad.getByRole("button", { name: "Create" })).toBeDisabled();

  await fileInput.setInputFiles({ name: "shop.png", mimeType: "image/png", buffer: image });
  await expect(launchpad.locator("[data-launchpad-file-name]")).toHaveText("shop.png");
  await expect(launchpad.getByRole("textbox", { name: "Name" })).toHaveValue("Online shop");
  await expect(launchpad.getByRole("alert")).toHaveCount(0);
  const diagramId = await createFromLaunchpad(page);

  const { revision, document } = await storedDocument(page, diagramId);
  expect(revision).toBe(1);
  expect(withoutIdAndTimes(JSON.stringify(document))).toEqual(withoutIdAndTimes(exported));
});

test("EX-13.4 an image of a deleted diagram gets an id of its own too", async ({ page }) => {
  await openOnlineShopFromServer(page);
  const image = await exportScope(page, "SVG");
  await page.goto("/");
  await dropBytes(page, imageDrop("shop.svg", image));
  await expect(launchpadOf(page).getByRole("radio", { name: "Open a file" })).toBeChecked();
  // The old id is free again, and still not taken.
  expect((await page.request.delete(`/api/diagrams/${onlineShopId}`)).ok()).toBe(true);
  const diagramId = await createFromLaunchpad(page);
  expect(diagramId).not.toBe(onlineShopId);
  expect(await idsOnServer(page)).toEqual([diagramId]);
});

test("EX-13.4 Open file opens an image as a draft that only Save puts on the server", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "showOpenFilePicker", { value: undefined, configurable: true });
  });
  await openOnlineShopFromServer(page);
  const image = await exportScope(page, "PNG");
  await page.goto("/");
  const openChooser = () => page.getByRole("button", { name: "Open file" }).click();
  await chooseImage(page, openChooser, { name: "shop.png", bytes: image });
  const diagramId = await openedDiagramId(page, onlineShopId);
  // On a server Save never asks where, so its status has no "not saved yet".
  await expect(page.getByTestId("saved-state")).toHaveText("unsaved changes");
  expect(await idsOnServer(page)).toEqual([onlineShopId]);
  await page.keyboard.press("ControlOrMeta+s");
  await expect.poll(() => idsOnServer(page)).toContain(diagramId);
});

test("EX-13.6 an SVG dropped on the start page is only read", async ({ page, server }) => {
  await openOnlineShopFromServer(page);
  const image = await exportScope(page, "SVG");
  const watchedPage = await page.context().newPage();
  const watched = await watchForDrawnImages(watchedPage, server.origin);
  await watchedPage.goto("/");
  await dropBytes(watchedPage, imageDrop("without.svg", withAttacks(plainSvg)));
  await expect(watchedPage.getByText(noDiagramMessage)).toBeVisible();
  await expect(launchpadOf(watchedPage)).toHaveCount(0);
  await dropBytes(watchedPage, imageDrop("with.svg", withAttacks(image.toString("utf8"))));
  const nameField = launchpadOf(watchedPage).getByRole("textbox", { name: "Name" });
  await expect(nameField).toHaveValue("Online shop");
  await watched.expectNothingDrawn();
  expect(await idsOnServer(page)).toEqual([onlineShopId]);
});
