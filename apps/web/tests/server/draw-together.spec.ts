// Drawing together while presenting, against the real binary (RT-09.1, RT-09.2, RT-09.4, RT-09.5): the
// admin shares, the member presents at another zoom, and a guest looks at the diagram and does not present.
import type { Locator, Page } from "@playwright/test";

import { blogFile, blogFileText, dropFile } from "../e2e/diagram-files";
import { boxOf } from "../e2e/canvas-behavior-pages";
import { admin, member } from "./account-steps";
import { openOnlineShop, storeOnlineShop } from "./diagram-steps";
import { present, presentationBar } from "./follow-steps";
import { refuseLiveConnections } from "./live-steps";
import {
  isPresence,
  type LiveFrame,
  openForGuest,
  openForMemberAndAdmin,
  otherPointers,
  recordLiveFrames,
  screenPointOf,
  type SeveralPeople,
  wideScreen,
  zoomOf,
} from "./presence-steps";
import { expect, test } from "./server-fixture";
import { openVisitorPage, shareOnlineShop } from "./sharing-steps";

test.use({ viewport: wideScreen });

type Place = { x: number; y: number };

const shareToggle = (page: Page) =>
  presentationBar(page).getByRole("button", { name: "Share my drawings" });
const ownDrawings = (page: Page) => page.locator("[data-presentation-drawings] [data-drawing]");
const othersDrawings = (page: Page) => page.locator("[data-others-drawings] [data-drawing]");
const isDrawing = ({ text }: LiveFrame) => text.startsWith('{"type":"drawing"');
const barButton = (page: Page, name: string) =>
  presentationBar(page).getByRole("button", { name, exact: true });

async function chooseTool(page: Page, name: string): Promise<void> {
  await presentationBar(page).getByRole("radio", { name, exact: true }).click();
}

/**
 * Draws through these points of the diagram, and lets go at the last one unless told otherwise. Tells
 * when the pen went down.
 */
async function draw(page: Page, places: Place[], isLetGo = true): Promise<number> {
  const points = await Promise.all(places.map((place) => screenPointOf(page, place)));
  await page.mouse.move(points[0]!.x, points[0]!.y);
  const startedAt = Date.now();
  await page.mouse.down();
  for (const point of points.slice(1)) {
    await page.mouse.move(point.x, point.y, { steps: 5 });
  }
  if (isLetGo) {
    await page.mouse.up();
  }
  return startedAt;
}

/** The corners of a drawing in the diagram, whatever the page's zoom. */
async function cornersInDiagram(page: Page, drawing: Locator): Promise<number[]> {
  const [box, origin, zoom] = await Promise.all([
    boxOf(drawing),
    screenPointOf(page, { x: 0, y: 0 }),
    zoomOf(page),
  ]);
  return [
    (box.x - origin.x) / zoom,
    (box.y - origin.y) / zoom,
    (box.x + box.width - origin.x) / zoom,
    (box.y + box.height - origin.y) / zoom,
  ];
}

/** The drawing is at the same place of the diagram on both pages. */
async function expectSamePlace(page: Page, otherPage: Page, tool: string): Promise<void> {
  const own = ownDrawings(page).and(page.locator(`[data-drawing="${tool}"]`));
  const shown = othersDrawings(otherPage).and(otherPage.locator(`[data-drawing="${tool}"]`));
  await expect(shown).toHaveCount(1);
  await expect
    .poll(async () => {
      const [corners, shownCorners] = await Promise.all([
        cornersInDiagram(page, own),
        cornersInDiagram(otherPage, shown),
      ]);
      const offsets = corners.map((corner, side) => Math.abs(corner - shownCorners[side]!));
      // How wide letters are drawn depends a little on the zoom.
      return Math.max(...(tool === "text" ? offsets.slice(0, 2) : offsets));
    })
    .toBeLessThan(6);
}

/** The admin and the member present, the admin in a smaller window and so at another zoom. */
async function openForTwoWhoPresent(people: SeveralPeople) {
  const { adminPage } = await openForMemberAndAdmin(people);
  await adminPage.setViewportSize({ width: 1100, height: 800 });
  await present(adminPage);
  await present(people.page);
  await expect
    .poll(async () => Math.abs((await zoomOf(adminPage)) - (await zoomOf(people.page))))
    .toBeGreaterThan(0.05);
  return { adminPage, page: people.page };
}

async function share(page: Page): Promise<void> {
  await shareToggle(page).click();
  await expect(shareToggle(page)).toHaveAttribute("aria-pressed", "true");
}

test("RT-09.1 the toggle is off whenever presenting starts, works by keyboard, and nothing is sent before it is on", async ({
  page,
  request,
  browser,
  server,
}) => {
  const frames = recordLiveFrames(page);
  const { adminPage } = await openForMemberAndAdmin({ page, request, browser, server });
  await present(adminPage);
  await present(page);
  await expect(shareToggle(page)).toHaveAttribute("aria-pressed", "false");
  await chooseTool(page, "Pen");
  await draw(page, [
    { x: 400, y: 300 },
    { x: 500, y: 340 },
  ]);
  // The server knows that this person presents, so drawings could go.
  await expect
    .poll(() =>
      frames.some(
        (frame) => frame.isSent && isPresence(frame) && frame.text.includes('"is_presenting":true'),
      ),
    )
    .toBe(true);
  await page.waitForTimeout(500);
  expect(frames.filter((frame) => frame.isSent && isDrawing(frame))).toEqual([]);
  await expect(othersDrawings(adminPage)).toHaveCount(0);

  await shareToggle(page).focus();
  await expect(presentationBar(page).locator("[data-slot=tooltip-content]")).toHaveText(
    "Share my drawings",
  );
  await page.keyboard.press("Enter");
  await expect(shareToggle(page)).toHaveAttribute("aria-pressed", "true");
  // What was drawn before it is shared too.
  await expect(othersDrawings(adminPage)).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(shareToggle(page)).toHaveAttribute("aria-pressed", "false");
  await expect(othersDrawings(adminPage)).toHaveCount(0);

  await share(page);
  await barButton(page, "Stop presenting").click();
  await present(page);
  await expect(shareToggle(page)).toHaveAttribute("aria-pressed", "false");
});

test("RT-09.1 the shared view, /draw and an editor without a live connection have no toggle", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  await openOnlineShop(page);
  const shareId = await shareOnlineShop(page.request);
  const visitorPage = await openVisitorPage(browser, server.origin);
  await visitorPage.goto(`/s/${shareId}`);
  await expect(visitorPage.locator("[data-table-node]").first()).toBeVisible();
  await expect(visitorPage.getByRole("button", { name: "Share my drawings" })).toHaveCount(0);
  await visitorPage.goto("/draw");
  await dropFile(visitorPage, { name: blogFile.name, text: blogFileText });
  await present(visitorPage);
  await expect(shareToggle(visitorPage)).toHaveCount(0);
  await refuseLiveConnections(page);
  await openOnlineShop(page);
  await present(page);
  await expect(shareToggle(page)).toHaveCount(0);
});

test("RT-09.2 everybody who presents sees a stroke while it is drawn, at its place at another zoom", async ({
  page,
  request,
  browser,
  server,
}) => {
  const people = { page, request, browser, server };
  const frames = recordLiveFrames(page);
  const { adminPage } = await openForTwoWhoPresent(people);
  let guestFrames: LiveFrame[] = [];
  const guestPage = await openForGuest(people, (opened) => {
    guestFrames = recordLiveFrames(opened);
  });
  await share(adminPage);
  await chooseTool(adminPage, "Pen");
  const startedAt = await draw(
    adminPage,
    [
      { x: 400, y: 300 },
      { x: 480, y: 380 },
      { x: 560, y: 320 },
    ],
    false,
  );
  // Not let go yet.
  await expectSamePlace(adminPage, page, "pen");
  const firstNews = frames.find(({ isSent, text }) => !isSent && text.includes('"put_stroke"'));
  expect(firstNews!.at - startedAt).toBeLessThanOrEqual(500);
  await adminPage.mouse.up();

  for (const tool of ["Arrow", "Box", "Highlighter"]) {
    await chooseTool(adminPage, tool);
    await draw(adminPage, [
      { x: 420, y: 420 },
      { x: 600, y: 520 },
    ]);
    await expectSamePlace(adminPage, page, tool.toLowerCase());
  }
  await chooseTool(adminPage, "Text");
  const textPoint = await screenPointOf(adminPage, { x: 430, y: 560 });
  await adminPage.mouse.click(textPoint.x, textPoint.y);
  await adminPage.keyboard.type("Is <b>this</b> used?");
  await adminPage.keyboard.press("Enter");
  await expectSamePlace(adminPage, page, "text");
  await expect(othersDrawings(page).filter({ hasText: "Is <b>this</b> used?" })).toHaveCount(1);

  // The guest has the diagram open and does not present.
  await expect(guestPage.locator("[data-others-drawings]")).toHaveCount(0);
  expect(guestFrames.filter(isDrawing)).toEqual([]);
  await present(guestPage);
  await expect(othersDrawings(guestPage)).toHaveCount(5);
});

test("RT-09.2 a laser shows with its person's name, in place of their pointer", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { adminPage } = await openForTwoWhoPresent({ page, request, browser, server });
  const goRound = async (step: number) => {
    const { x, y } = await screenPointOf(adminPage, { x: 480 + step * 6, y: 360 });
    await adminPage.mouse.move(x, y);
  };
  await goRound(0);
  await expect(otherPointers(page)).toHaveCount(1);
  await share(adminPage);
  const laserName = page.locator("[data-other-laser]");
  let step = 0;
  await expect
    .poll(async () => {
      await goRound((step += 1) % 20);
      return {
        names: await laserName.allTextContents(),
        pointers: await otherPointers(page).count(),
      };
    })
    .toEqual({ names: [admin.name], pointers: 0 });
  // It fades once it is still.
  await expect(laserName).toHaveCount(0);
});

test("RT-09.2 RT-09.4 erase, undo, move and Clear all change one's own drawings alone, for everybody", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { adminPage } = await openForTwoWhoPresent({ page, request, browser, server });
  await share(adminPage);
  await share(page);
  const top = [
    { x: 400, y: 300 },
    { x: 560, y: 300 },
  ];
  const bottom = [
    { x: 400, y: 480 },
    { x: 560, y: 480 },
  ];
  await chooseTool(page, "Pen");
  await draw(page, top);
  await chooseTool(adminPage, "Pen");
  await draw(adminPage, top);
  await draw(adminPage, bottom);
  await expect(othersDrawings(page)).toHaveCount(2);
  await expect(othersDrawings(adminPage)).toHaveCount(1);

  // Where a stroke of each is, the eraser takes one's own.
  await chooseTool(adminPage, "Eraser");
  await draw(adminPage, [{ x: 480, y: 300 }]);
  await expect(othersDrawings(page)).toHaveCount(1);
  await expect(othersDrawings(adminPage)).toHaveCount(1);
  await expect(ownDrawings(page)).toHaveCount(1);
  await barButton(adminPage, "Undo drawing").click();
  await expect(othersDrawings(page)).toHaveCount(2);

  await barButton(adminPage, "Clear all drawings").click();
  await expect(othersDrawings(page)).toHaveCount(0);
  await expect(othersDrawings(adminPage)).toHaveCount(1);
  await expect(ownDrawings(page)).toHaveCount(1);

  // With nothing of one's own there, Move and the eraser find nothing.
  await chooseTool(adminPage, "Eraser");
  await draw(adminPage, [{ x: 480, y: 300 }]);
  await expect(othersDrawings(adminPage)).toHaveCount(1);
  await expect(barButton(adminPage, "Clear all drawings")).toBeDisabled();

  await chooseTool(page, "Move drawings");
  await draw(page, [
    { x: 480, y: 300 },
    { x: 520, y: 400 },
  ]);
  await expectSamePlace(page, adminPage, "pen");
});

test("RT-09.5 the bar says who shares, and a screen reader hears who started and stopped", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { adminPage } = await openForTwoWhoPresent({ page, request, browser, server });
  const sharers = presentationBar(page).locator("[data-drawing-sharers]");
  const announcement = presentationBar(page).locator("[data-sharers-announcement]");
  await expect(sharers).toHaveCount(0);
  await share(adminPage);
  await expect(sharers).toHaveText(`${admin.name} shares their drawings`);
  await expect(announcement).toHaveText(`${admin.name} started sharing drawings.`);
  await share(page);
  await expect(presentationBar(adminPage).locator("[data-drawing-sharers]")).toHaveText(
    `${member.name} shares their drawings`,
  );
  await barButton(adminPage, "Stop presenting").click();
  await expect(sharers).toHaveCount(0);
  await expect(announcement).toHaveText(`${admin.name} stopped sharing drawings.`);
});
