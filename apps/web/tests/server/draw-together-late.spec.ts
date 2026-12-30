// Who comes later, when shared drawings go, and more of them than the server takes, against the real
// binary (RT-09.3, RT-09.7).
import type { Page } from "@playwright/test";

import {
  barButton,
  chooseTool,
  draw,
  othersDrawings,
  ownDrawings,
  type Place,
  share,
  shareToggle,
} from "./draw-together-steps";
import { present, presentationBar } from "./follow-steps";
import { avatars, openForMemberAndAdmin, wideScreen } from "./presence-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: wideScreen });

/** How soon the drawings are gone for the others (RT-09.3). */
const goneWithin = { timeout: 2000 };

const line: Place[] = [
  { x: 400, y: 300 },
  { x: 560, y: 340 },
];
const lowerLine: Place[] = [
  { x: 400, y: 480 },
  { x: 560, y: 520 },
];

async function shareTwoLines(page: Page): Promise<void> {
  await share(page);
  await chooseTool(page, "Pen");
  await draw(page, line);
  await draw(page, lowerLine);
  await expect(ownDrawings(page)).toHaveCount(2);
}

test("RT-09.3 who presents later sees what is shared, and it goes with the toggle, presenting and the tab", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { adminPage } = await openForMemberAndAdmin({ page, request, browser, server });
  await present(adminPage);
  await shareTwoLines(adminPage);
  await present(page);
  await expect(othersDrawings(page)).toHaveCount(2);

  await shareToggle(adminPage).click();
  await expect(othersDrawings(page)).toHaveCount(0, goneWithin);
  // They stay one's own, and are shared again.
  await expect(ownDrawings(adminPage)).toHaveCount(2);
  await share(adminPage);
  await expect(othersDrawings(page)).toHaveCount(2);

  await barButton(adminPage, "Stop presenting").click();
  await expect(othersDrawings(page)).toHaveCount(0, goneWithin);
  await present(adminPage);
  await shareTwoLines(adminPage);
  await expect(othersDrawings(page)).toHaveCount(2);

  // Whoever looks away and presents again gets all of it too.
  await barButton(page, "Stop presenting").click();
  await expect(othersDrawings(page)).toHaveCount(0);
  await present(page);
  await expect(othersDrawings(page)).toHaveCount(2);

  await adminPage.close();
  await expect(othersDrawings(page)).toHaveCount(0, goneWithin);
  await expect(presentationBar(page).locator("[data-drawing-sharers]")).toHaveCount(0);
});

/** The most strokes that the server takes of one person (`MOST_STROKES` in shared_drawings.rs). */
const mostStrokes = 500;

test("RT-09.7 one drawing too many is not shared and the bar says so, until something is erased", async ({
  page,
  request,
  browser,
  server,
}) => {
  test.setTimeout(180_000);
  const { adminPage } = await openForMemberAndAdmin({ page, request, browser, server });
  await present(adminPage);
  await present(page);
  await share(adminPage);
  await chooseTool(adminPage, "Pen");
  // Dots so far apart that the eraser takes one, and above the bar.
  const dotOnScreen = (number: number) => ({
    x: 100 + (number % 26) * 50,
    y: 80 + Math.floor(number / 26) * 36,
  });
  const tooMany = presentationBar(adminPage).getByRole("alert");
  for (let number = 0; number < mostStrokes; number += 1) {
    const { x, y } = dotOnScreen(number);
    await adminPage.mouse.click(x, y);
  }
  await expect(othersDrawings(page)).toHaveCount(mostStrokes, { timeout: 30_000 });
  await expect(tooMany).toHaveText("");

  const last = dotOnScreen(mostStrokes);
  await adminPage.mouse.click(last.x, last.y);
  await expect(tooMany).toHaveText("There are too many drawings to share.");
  await expect(ownDrawings(adminPage)).toHaveCount(mostStrokes + 1);
  await expect(othersDrawings(page)).toHaveCount(mostStrokes);

  await chooseTool(adminPage, "Eraser");
  const first = dotOnScreen(0);
  await adminPage.mouse.click(first.x, first.y);
  await expect(ownDrawings(adminPage)).toHaveCount(mostStrokes);
  await expect(tooMany).toHaveText("");
  // The one that was refused has the room now, and the connection was there all the time.
  await expect(othersDrawings(page)).toHaveCount(mostStrokes);
  await expect(avatars(adminPage)).toHaveCount(1);
  await barButton(adminPage, "Clear all drawings").click();
  await expect(othersDrawings(page)).toHaveCount(0);
});
