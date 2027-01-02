// A control of the canvas that the keyboard reaches comes into view (#1097), the same steps on the
// design preview, which scrolls to it, and on the real canvas, which pans. A click moves nothing.
import { expect, test, type Locator, type Page } from "@playwright/test";

import { pressTab } from "./browser-abilities";
import {
  boxOf,
  card,
  centerOf,
  emptyCanvasPoint,
  groupHeader,
  groupToggle,
  groupToolbar,
  note,
  openSample,
  selectGroup,
  sides,
  waitUntilStill,
  type Side,
} from "./canvas-behavior-pages";
import { closeIssuesPanel } from "./design-parity-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

const canvasRegion = (page: Page) => page.getByRole("region", { name: "Diagram canvas" });
const noteToggle = (page: Page, noteId: string) =>
  page.locator(`button[data-note-controls="${noteId}"]`);
const noteToolbar = (page: Page, noteId: string) =>
  page.locator(`[role="toolbar"][data-note-controls="${noteId}"]`);

/** Opens the online shop at 100% on either page, with the canvas up to the window's right edge. */
async function openAtFullSize(page: Page, side: Side): Promise<void> {
  await openSample(page, side);
  await closeIssuesPanel(page);
  await page.keyboard.press("ControlOrMeta+0");
  await expect.poll(async () => Math.round((await boxOf(card(page, "users"))).width)).toBe(240);
  await waitUntilStill(card(page, "users"));
}

/** Moves the diagram on screen, as with a trackpad, by whole pixels. */
async function moveDiagram(
  page: Page,
  followed: Locator,
  distance: { x: number; y: number },
): Promise<void> {
  const before = await boxOf(followed);
  const point = await emptyCanvasPoint(page);
  await page.mouse.move(point.x, point.y);
  // Never straight up or down: a mouse wheel's notch, which zooms the real canvas, is.
  const acrossPixels = Math.round(distance.x) || 1;
  const downPixels = Math.round(distance.y);
  await page.mouse.wheel(-acrossPixels, -downPixels);
  await expect
    .poll(async () => {
      const now = await boxOf(followed);
      return Math.max(
        Math.abs(now.x - before.x - acrossPixels),
        Math.abs(now.y - before.y - downPixels),
      );
    })
    .toBeLessThan(2);
  await waitUntilStill(followed);
}

/** Moves the diagram until an element's middle is in the middle of the canvas. */
async function moveToMiddle(page: Page, element: Locator): Promise<void> {
  const canvasMiddle = await centerOf(canvasRegion(page));
  const elementMiddle = await centerOf(element);
  await moveDiagram(page, element, {
    x: canvasMiddle.x - elementMiddle.x,
    y: canvasMiddle.y - elementMiddle.y,
  });
}

/** Moves the diagram until an element's left edge is this far past the canvas's right edge. */
async function movePastRightEdge(page: Page, element: Locator, pixelsPast: number): Promise<void> {
  const canvasBox = await boxOf(canvasRegion(page));
  const elementBox = await boxOf(element);
  await moveDiagram(page, element, {
    x: canvasBox.x + canvasBox.width + pixelsPast - elementBox.x,
    y: 0,
  });
}

/** Whether an element is wholly inside the canvas on screen. */
async function isInsideCanvas(page: Page, element: Locator): Promise<boolean> {
  const canvasBox = await boxOf(canvasRegion(page));
  const elementBox = await boxOf(element);
  return (
    elementBox.x >= canvasBox.x - 1 &&
    elementBox.y >= canvasBox.y - 1 &&
    elementBox.x + elementBox.width <= canvasBox.x + canvasBox.width + 1 &&
    elementBox.y + elementBox.height <= canvasBox.y + canvasBox.height + 1
  );
}

/** Gives a stop the focus without scrolling to it, as the place the next Tab starts from. */
async function focusWhereItIs(stop: Locator): Promise<void> {
  await stop.evaluate((element: HTMLElement) => element.focus({ preventScroll: true }));
  await expect(stop).toBeFocused();
}

/** Reaches a palette button from the toolbar it opened, whose first color comes right after it. */
async function tabBackToToggle(page: Page, toggle: Locator, toolbar: Locator): Promise<void> {
  await focusWhereItIs(toolbar.getByRole("radio").first());
  expect(await isInsideCanvas(page, toggle)).toBe(false);
  await pressTab(page, "backward");
  await expect(toggle).toBeFocused();
  await expect.poll(() => isInsideCanvas(page, toggle)).toBe(true);
}

for (const side of sides) {
  test.describe(`focus in view on the ${side} page`, () => {
    test(`TH-04.1 a group's palette button past the right edge comes into view with the focus (${side})`, async ({
      page,
    }) => {
      await openAtFullSize(page, side);
      await moveToMiddle(page, groupHeader(page, "sales"));
      await selectGroup(page, "sales");
      await groupToggle(page, "sales").click();
      await expect(groupToolbar(page, "sales")).toBeVisible();
      await movePastRightEdge(page, groupToggle(page, "sales"), 20);
      await tabBackToToggle(page, groupToggle(page, "sales"), groupToolbar(page, "sales"));
    });

    test(`TH-04.1 a note's palette button past the right edge comes into view with the focus (${side})`, async ({
      page,
    }) => {
      const noteId = "note-ungrouped";
      await openAtFullSize(page, side);
      await moveToMiddle(page, note(page, noteId));
      const noteMiddle = await centerOf(note(page, noteId));
      await page.mouse.click(noteMiddle.x, noteMiddle.y);
      await noteToggle(page, noteId).click();
      await expect(noteToolbar(page, noteId)).toBeVisible();
      await movePastRightEdge(page, noteToggle(page, noteId), 20);
      await tabBackToToggle(page, noteToggle(page, noteId), noteToolbar(page, noteId));
    });

    test(`TH-04.1 a column's comment icon past the bottom edge comes into view with the focus (${side})`, async ({
      page,
    }) => {
      await openAtFullSize(page, side);
      const tableIcon = card(page, "users").locator("[data-table-comment-icon]");
      const columnIcon = card(page, "users").locator("[data-column-comment-icon]");
      const canvasBox = await boxOf(canvasRegion(page));
      const columnIconBox = await boxOf(columnIcon);
      await moveDiagram(page, columnIcon, {
        x: 0,
        y: canvasBox.y + canvasBox.height + 10 - columnIconBox.y,
      });
      await focusWhereItIs(tableIcon);
      expect(await isInsideCanvas(page, columnIcon)).toBe(false);
      await page.keyboard.press("Tab");
      await expect(columnIcon).toBeFocused();
      await expect.poll(() => isInsideCanvas(page, columnIcon)).toBe(true);
    });

    test(`TH-04.1 a click on a palette button cut by the right edge moves nothing (${side})`, async ({
      page,
    }) => {
      await openAtFullSize(page, side);
      await moveToMiddle(page, groupHeader(page, "sales"));
      await selectGroup(page, "sales");
      const toggle = groupToggle(page, "sales");
      await movePastRightEdge(page, toggle, -14);
      const before = await boxOf(toggle);
      await page.mouse.click(before.x + 7, before.y + before.height / 2);
      await expect(groupToolbar(page, "sales")).toBeVisible();
      await waitUntilStill(toggle);
      expect(await boxOf(toggle)).toEqual(before);
    });
  });
}
