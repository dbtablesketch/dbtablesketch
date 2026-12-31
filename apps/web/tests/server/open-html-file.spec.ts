// A diagram's HTML file opened in the app on the server build (EX-14.5): Open a file in the launchpad, a
// drop on the start page, and Open file; another HTML file creates nothing.
import type { Page } from "@playwright/test";

import { dropBytes } from "../e2e/diagram-files";
import {
  exportAs,
  noDiagramInHtmlMessage,
  otherHtmlFile,
  withPageAttacks,
} from "../e2e/html-file-pages";
import {
  chooseImage,
  openedDiagramId,
  watchForDrawnImages,
  withoutIdAndTimes,
} from "../e2e/open-image-pages";
import { onlineShopId, openOnlineShopFromServer, storedDocument } from "./diagram-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const mediaType = "text/html";

const launchpadOf = (page: Page) => page.getByRole("dialog", { name: "New diagram" });

async function idsOnServer(page: Page): Promise<string[]> {
  const list = await page.request.get("/api/diagrams");
  return ((await list.json()) as { id: string }[]).map(({ id }) => id);
}

test("EX-14.5 Open a file takes the HTML file and creates a new diagram that equals the exported one", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  const html = await exportAs(page, "HTML file");
  const exported = await exportAs(page, "JSON");
  await page.goto("/?new");
  const launchpad = launchpadOf(page);
  await launchpad.getByRole("radio", { name: "Open a file" }).check();
  const fileInput = launchpad.locator("[data-launchpad-file-input]");
  await fileInput.setInputFiles({
    name: "orders.html",
    mimeType: mediaType,
    buffer: otherHtmlFile,
  });
  await expect(launchpad.getByRole("alert")).toContainText(noDiagramInHtmlMessage);
  await expect(launchpad.getByRole("button", { name: "Create" })).toBeDisabled();

  await fileInput.setInputFiles({ name: "shop.dbts.html", mimeType: mediaType, buffer: html });
  await expect(launchpad.locator("[data-launchpad-file-name]")).toHaveText("shop.dbts.html");
  await expect(launchpad.getByRole("alert")).toHaveCount(0);
  await launchpad.getByRole("button", { name: "Create" }).click();
  const diagramId = await openedDiagramId(page, onlineShopId);
  await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
  const { document } = await storedDocument(page, diagramId);
  expect(withoutIdAndTimes(JSON.stringify(document))).toEqual(withoutIdAndTimes(exported));
});

test("EX-14.5 the HTML file dropped on the start page is only read, and waits in the launchpad", async ({
  page,
  server,
}) => {
  await openOnlineShopFromServer(page);
  const html = await exportAs(page, "HTML file");
  const watchedPage = await page.context().newPage();
  const watched = await watchForDrawnImages(watchedPage, server.origin);
  await watchedPage.goto("/");
  await dropBytes(watchedPage, { name: "orders.html", bytes: otherHtmlFile, mediaType });
  await expect(watchedPage.getByText(noDiagramInHtmlMessage)).toBeVisible();
  await expect(launchpadOf(watchedPage)).toHaveCount(0);
  const bytes = withPageAttacks(html);
  await dropBytes(watchedPage, { name: "shop.dbts.html", bytes, mediaType });
  const nameField = launchpadOf(watchedPage).getByRole("textbox", { name: "Name" });
  await expect(nameField).toHaveValue("Online shop");
  await watched.expectNothingDrawn();
  expect(await idsOnServer(page)).toEqual([onlineShopId]);
});

test("EX-14.5 Open file opens the HTML file as a draft that only Save puts on the server", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "showOpenFilePicker", { value: undefined, configurable: true });
  });
  await openOnlineShopFromServer(page);
  const html = await exportAs(page, "HTML file");
  await page.goto("/");
  const openChooser = () => page.getByRole("button", { name: "Open file" }).click();
  await chooseImage(page, openChooser, { name: "shop.dbts.html", bytes: html });
  const diagramId = await openedDiagramId(page, onlineShopId);
  // On a server Save never asks where, so its status has no "not saved yet".
  await expect(page.getByTestId("saved-state")).toHaveText("unsaved changes");
  expect(await idsOnServer(page)).toEqual([onlineShopId]);
  await page.keyboard.press("ControlOrMeta+s");
  await expect.poll(() => idsOnServer(page)).toContain(diagramId);
});
