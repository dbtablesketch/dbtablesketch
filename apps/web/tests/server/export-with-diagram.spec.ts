// Images that hold the diagram on the server build, against the real binary: Include the diagram
// starts off for a private diagram and on for a public one and in the playground (EX-13.1), and the
// pictures the editor sends by itself never hold the diagram (EX-13.7).
import type { Page } from "@playwright/test";

import { linkHash, linkSql } from "../e2e/diagram-links-pages";
import { downloadBytes, exportDialog, openExportWithFormat } from "../e2e/export-images-pages";
import {
  chunkTypesOf,
  documentsInPng,
  everythingInPng,
  includeDiagramOption,
  wordsFoundIn,
} from "../e2e/images-with-diagram";
import { expectTablesInStatusBar } from "../e2e/import-dialog-pages";
import {
  accessChoice,
  accessDialog,
  openManageAccess,
  publicBadge,
} from "../e2e/manage-access-pages";
import { setUpThroughApi } from "./account-steps";
import {
  onlineShopId,
  openOnlineShop,
  openOnlineShopFromServer,
  renameDiagram,
  storeOnlineShop,
} from "./diagram-steps";
import { recordSentPictures, revisionsOf, storedPicture } from "./picture-steps";
import { expect, test } from "./server-fixture";
import { openVisitorPage, shareOnlineShop } from "./sharing-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

/** Opens the dialog for each format that has the option, and reads how it starts. */
async function expectOptionAtFirst(page: Page, isOn: boolean): Promise<void> {
  for (const formatLabel of ["PNG", "SVG"]) {
    const dialog = await openExportWithFormat(page, formatLabel);
    const option = includeDiagramOption(dialog);
    await expect(option, formatLabel).toBeChecked({ checked: isOn });
    // The other way, which the next time forgets.
    await option.setChecked(!isOn);
    await page.keyboard.press("Escape");
    await expect(exportDialog(page)).toBeHidden();
  }
}

/** Chooses who can open the diagram in Manage access, and waits until the server has it. */
async function chooseAccess(page: Page, choice: "Private" | "Public"): Promise<void> {
  await openManageAccess(page);
  const answered = page.waitForResponse((response) => response.url().endsWith("/visibility"));
  await accessChoice(page, choice).check();
  expect((await answered).status()).toBe(200);
  await page.keyboard.press("Escape");
  await expect(accessDialog(page)).toHaveCount(0);
  await expect(publicBadge(page)).toHaveCount(choice === "Public" ? 1 : 0);
}

test("EX-13.1 Include the diagram starts off for a private diagram and on for a public one, each time", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  await expectOptionAtFirst(page, false);
  await chooseAccess(page, "Public");
  await expectOptionAtFirst(page, true);
  await chooseAccess(page, "Private");
  await expectOptionAtFirst(page, false);
});

test("EX-13.1 it starts off for a diagram that is not saved on the server yet", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  // A link opens a draft that only Save creates on the server.
  await page.goto(`/${linkHash("ddl", linkSql)}`);
  await expect(page).toHaveURL(/\/d\/[^/?#]+$/);
  await expectTablesInStatusBar(page, 2);
  await expect(page.getByTestId("saved-state")).toHaveText("unsaved changes");
  await expectOptionAtFirst(page, false);
});

test("EX-13.1 it starts on in the playground, whose diagrams are in the browser", async ({
  page,
  browser,
  server,
}) => {
  await setUpThroughApi(page.request);
  const visitor = await openVisitorPage(browser, server.origin);
  await visitor.goto("/draw?new");
  await visitor.getByRole("dialog").getByRole("button", { name: "Create" }).click();
  await expect(visitor).toHaveURL(/\/draw\/d\/[^/?#]+$/);
  await expectOptionAtFirst(visitor, true);
  await visitor.context().close();
});

/** The four-letter names of a WebP file's chunks (RIFF: a name, a length, data, even lengths). */
function webpChunkNames(webp: Buffer): string[] {
  expect(webp.toString("latin1", 0, 4) + webp.toString("latin1", 8, 12)).toBe("RIFFWEBP");
  const names: string[] = [];
  for (let start = 12; start + 8 <= webp.length;) {
    names.push(webp.toString("latin1", start, start + 4).trim());
    const length = webp.readUInt32LE(start + 4);
    start += 8 + length + (length % 2);
  }
  return names;
}

test("EX-13.7 the thumbnail and the share image hold no diagram after an export that did", async ({
  page,
}) => {
  await storeOnlineShop(page);
  const shareId = await shareOnlineShop(page.request);
  await openOnlineShop(page);
  const dialog = await openExportWithFormat(page, "PNG");
  await expect(includeDiagramOption(dialog)).toBeChecked();
  const exported = await downloadBytes(page, dialog);
  expect(documentsInPng(exported)).toHaveLength(1);

  const sent = recordSentPictures(page, onlineShopId);
  await renameDiagram(page, "Corner shop");
  await expect.poll(() => revisionsOf(sent, "thumbnail").length).toBeGreaterThan(0);
  await expect.poll(() => revisionsOf(sent, "share-image").length).toBeGreaterThan(0);

  // The server keeps the bytes it was sent. A comment of the shop, which no picture shows.
  const hiddenWords = ["People who can sign in and order", "dbtablesketch"];
  expect(wordsFoundIn(everythingInPng(exported), hiddenWords)).toEqual(hiddenWords);
  const shareImage = await storedPicture(page.request, `/api/shared/${shareId}/image.png`);
  expect(documentsInPng(shareImage)).toEqual([]);
  for (const textType of ["iTXt", "tEXt", "zTXt", "eXIf"]) {
    expect(chunkTypesOf(shareImage)).not.toContain(textType);
  }
  expect(wordsFoundIn(everythingInPng(shareImage), hiddenWords)).toEqual([]);

  const thumbnail = await storedPicture(page.request, `/api/diagrams/${onlineShopId}/thumbnail`);
  // The picture alone: neither metadata (EXIF, XMP) nor a chunk of our own.
  const pictureChunks = ["VP8", "VP8L", "VP8X", "ALPH", "ICCP"];
  for (const name of webpChunkNames(thumbnail)) {
    expect(pictureChunks).toContain(name);
  }
  expect(wordsFoundIn(thumbnail, hiddenWords)).toEqual([]);
});
