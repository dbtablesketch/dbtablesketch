// The thumbnail and the share image show the revision they are sent with (PF-04.3), and one that cannot
// be drawn or never ends is given up in silence (PF-04.4). The page's clock is the test's, so nobody
// waits for the 60 seconds.
import type { Page } from "@playwright/test";

import { tableCount } from "../e2e/canvas-behavior-pages";
import {
  onlineShopId,
  openOnlineShop,
  renameDiagram,
  storedDiagram,
  storeOnlineShop,
} from "./diagram-steps";
import {
  controlPictures,
  countDifferentPixels,
  expectStoppedPictures,
  exportedSvg,
  recordSentPictures,
  releasePictures,
  revisionsOf,
  type SentPicture,
  setDrawingMode,
  shareImageKind,
  storedPicture,
  thumbnailKind,
} from "./picture-steps";
import { expect, test } from "./server-fixture";
import { shareOnlineShop } from "./sharing-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

/** The longest that a drawing may take, and the wait between two thumbnails. */
const minuteMilliseconds = 60_000;
const thumbnailAddress = `/api/diagrams/${onlineShopId}/thumbnail`;

/** Opens the public online shop with its pictures under the test's hand. */
async function openPublicShop(page: Page): Promise<{ sent: SentPicture[]; shareId: string }> {
  await page.clock.install();
  await controlPictures(page);
  await storeOnlineShop(page);
  const shareId = await shareOnlineShop(page.request);
  const sent = recordSentPictures(page, onlineShopId);
  await openOnlineShop(page);
  return { sent, shareId };
}

async function expectSaved(page: Page): Promise<void> {
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);
}

/** Renames the diagram and answers the revision that has the name. */
async function renameAndSave(page: Page, diagramName: string): Promise<number> {
  await renameDiagram(page, diagramName);
  await expectSaved(page);
  await expect.poll(async () => (await storedDiagram(page)).name).toBe(diagramName);
  return (await storedDiagram(page)).revision;
}

/** After pictures that were given up: the next change sends both, and nothing was said of the others. */
async function expectNextChangeIsDrawn(page: Page, sent: readonly SentPicture[]): Promise<void> {
  await expectSaved(page);
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
  expect(sent).toEqual([]);
  await setDrawingMode(page, "draw");
  const revision = await renameAndSave(page, "Village shop");
  // The share image waits for no minute, and the clock's jump over one would give it up.
  await expect.poll(() => revisionsOf(sent, "share-image")).toEqual([revision]);
  await page.clock.runFor(minuteMilliseconds);
  await expect.poll(() => revisionsOf(sent, "thumbnail")).toEqual([revision]);
}

test("PF-04.3 a table added while the pictures are drawn is not in them, and is in the next", async ({
  page,
}, testInfo) => {
  const { sent, shareId } = await openPublicShop(page);
  const svgBefore = await exportedSvg(page);
  await setDrawingMode(page, "hold");
  const revisionBefore = await renameAndSave(page, "Corner shop");
  await expectStoppedPictures(page, 2);

  await page
    .getByRole("toolbar", { name: "Canvas tools" })
    .getByRole("button", { name: "Table", exact: true })
    .click();
  await expect(tableCount(page)).toContainText("18 tables");
  await page.keyboard.press("Escape");
  await expect
    .poll(async () => (await storedDiagram(page)).revision)
    .toBeGreaterThan(revisionBefore);
  await expectSaved(page);
  expect(sent).toEqual([]);

  await releasePictures(page);
  await expect.poll(() => revisionsOf(sent, "thumbnail")).toEqual([revisionBefore]);
  const thumbnailBefore = await storedPicture(page.request, thumbnailAddress);
  expect(
    await countDifferentPixels(page, testInfo, "thumbnail-without-the-table", {
      stored: thumbnailBefore,
      svgText: svgBefore,
      kind: thumbnailKind,
    }),
  ).toBe(0);

  const svgAfter = await exportedSvg(page);
  const { revision } = await storedDiagram(page);
  // The share image without the table was overtaken, so only the one with it is sent. It waits for no
  // minute, and the clock's jump over one would give it up.
  await expect.poll(() => revisionsOf(sent, "share-image")).toEqual([revision]);
  await page.clock.runFor(minuteMilliseconds);
  await expect.poll(() => revisionsOf(sent, "thumbnail")).toEqual([revisionBefore, revision]);
  const later = [
    { label: "thumbnail", address: thumbnailAddress, kind: thumbnailKind },
    { label: "share-image", address: `/api/shared/${shareId}/image.png`, kind: shareImageKind },
  ];
  for (const { label, address, kind } of later) {
    const stored = await storedPicture(page.request, address);
    const picture = { stored, svgText: svgAfter, kind };
    expect(await countDifferentPixels(page, testInfo, `${label}-with-the-table`, picture)).toBe(0);
  }
});

test("PF-04.4 pictures that cannot be drawn are given up in silence, and the next change draws them", async ({
  page,
}) => {
  const { sent } = await openPublicShop(page);
  await setDrawingMode(page, "fail");
  await renameAndSave(page, "Corner shop");
  await expectStoppedPictures(page, 2);
  await expectNextChangeIsDrawn(page, sent);
});

test("PF-04.4 pictures that take longer than 60 seconds are given up in silence, and the next change draws them", async ({
  page,
}) => {
  const { sent } = await openPublicShop(page);
  await setDrawingMode(page, "hold");
  await renameAndSave(page, "Corner shop");
  await expectStoppedPictures(page, 2);
  await page.clock.runFor(minuteMilliseconds);
  await expectNextChangeIsDrawn(page, sent);

  // The given up drawings go on now, and find that nobody wants them.
  const sentBefore = sent.length;
  await releasePictures(page);
  await page.waitForTimeout(1000);
  expect(sent).toHaveLength(sentBefore);
});

test("PF-04.4 a thumbnail that never ends keeps nobody in the editor for longer than 60 seconds", async ({
  page,
}) => {
  await openPublicShop(page);
  await setDrawingMode(page, "hold");
  await renameAndSave(page, "Corner shop");
  await expectStoppedPictures(page, 2);
  await page.getByRole("link", { name: "Back to your diagrams" }).click();
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(new RegExp(`/d/${onlineShopId}$`));
  await page.clock.runFor(minuteMilliseconds);
  await expect(page).not.toHaveURL(/\/d\//);
});
