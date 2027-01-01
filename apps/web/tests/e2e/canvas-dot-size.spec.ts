// The connection dots keep their size on screen at every zoom (CV-19.1), on both canvases: on the
// table under the pointer, on every table while a line is drawn, and at rest, where they are
// see-through but found by the pointer. The real canvas gives its dots the zoom only where they are
// shown, and the others once the zoom stands still (#1557).
import { expect, test, type Page } from "@playwright/test";

import { boxOf, card, centerOf, openSample, sides, waitUntilStill } from "./canvas-behavior-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

const dotSelector = "[data-table-node] :is([data-connection-handle], .column-dot)";

/** The presses of `-` or `=` from 100% that reach each zoom (the steps of CV-01.2). */
const zooms = [
  { zoom: 0.25, key: "-", presses: 6 },
  { zoom: 0.5, key: "-", presses: 4 },
  { zoom: 1, key: "-", presses: 0 },
  { zoom: 2, key: "=", presses: 4 },
];

/**
 * The sizes on screen of the dots that are shown or see-through, each size once. The dot under the
 * pointer is drawn larger and is left out.
 */
const dotSizes = (page: Page, opacity: "0" | "1") =>
  page.locator(dotSelector).evaluateAll(
    (dots, wantedOpacity) => [
      ...new Set(
        dots
          .filter(
            (dot) => getComputedStyle(dot).opacity === wantedOpacity && !dot.matches(":hover"),
          )
          .map((dot) => {
            const { width, height } = dot.getBoundingClientRect();
            return `${width.toFixed(1)} x ${height.toFixed(1)}`;
          }),
      ),
    ],
    opacity,
  );

/** How many tables show a dot. */
const tablesShowingDots = (page: Page) =>
  page
    .locator(dotSelector)
    .evaluateAll(
      (dots) =>
        new Set(
          dots
            .filter((dot) => getComputedStyle(dot).opacity === "1")
            .map((dot) => dot.closest("[data-table-node]")),
        ).size,
    );

/** A row that nothing covers, with room to its right: its middle and the middle of its right dot. */
async function findUncoveredRow(page: Page) {
  const canvasBox = await boxOf(page.getByRole("region", { name: "Diagram canvas" }));
  const row = await page.evaluate((canvas) => {
    for (const element of document.querySelectorAll("[data-table-node] [data-column-row]")) {
      const box = element.getBoundingClientRect();
      const y = box.y + box.height / 2;
      const isInView =
        box.left > canvas.x + 20 &&
        box.right < canvas.x + canvas.width - 80 &&
        y > canvas.y + 80 &&
        y < canvas.y + canvas.height - 120;
      const isUncovered = [box.left + box.width / 2, box.right - 2].every((x) =>
        element.contains(document.elementFromPoint(x, y)),
      );
      if (isInView && isUncovered) {
        return { middle: { x: box.left + box.width / 2, y }, rightDot: { x: box.right, y } };
      }
    }
    return null;
  }, canvasBox);
  if (row === null) {
    throw new Error("No uncovered row on the canvas");
  }
  return row;
}

/** A table with rows that both canvases draw at every zoom used here. */
const middleTableId = "orders";
/** The trackpad pan of one wheel event, kept small so it is never taken for a mouse wheel notch. */
const largestWheelStep = 40;

/** Pans, as with a trackpad, until the table is in the middle of the canvas, and moves the pointer away. */
async function panTableToMiddle(page: Page, tableId: string): Promise<void> {
  const canvasMiddle = await centerOf(page.getByRole("region", { name: "Diagram canvas" }));
  const table = card(page, tableId);
  const tableMiddle = await centerOf(table);
  let leftX = tableMiddle.x - canvasMiddle.x;
  let leftY = tableMiddle.y - canvasMiddle.y;
  await page.mouse.move(canvasMiddle.x, canvasMiddle.y);
  while (Math.abs(leftX) >= 1 || Math.abs(leftY) >= 1) {
    const stepX = Math.max(-largestWheelStep, Math.min(largestWheelStep, leftX));
    const stepY = Math.max(-largestWheelStep, Math.min(largestWheelStep, leftY));
    await page.mouse.wheel(stepX, stepY);
    leftX -= stepX;
    leftY -= stepY;
  }
  await expect
    .poll(async () => {
      const middle = await centerOf(table);
      return Math.hypot(middle.x - canvasMiddle.x, middle.y - canvasMiddle.y);
    })
    .toBeLessThan(10);
  await page.mouse.move(2, 2);
  await waitUntilStill(table);
}

for (const side of sides) {
  for (const { zoom, key, presses } of zooms) {
    test(`CV-19.1 the connection dots are 10px on screen at ${zoom * 100}%, with the pointer on a table and while a line is drawn (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await page.mouse.move(2, 2);
      // The preview opens fitted to the view.
      await page.keyboard.press("ControlOrMeta+0");
      await expect(page.locator("[data-zoom-level]")).toContainText("100%");
      for (let press = 0; press < presses; press++) {
        await page.keyboard.press(key);
      }
      await expect(page.locator("[data-zoom-level]")).toContainText(`${zoom * 100}%`);
      await waitUntilStill(card(page, middleTableId));
      if (zoom > 1) {
        // Zoomed in, there may be no whole row in view.
        await panTableToMiddle(page, middleTableId);
      }

      await expect.poll(() => tablesShowingDots(page)).toBe(0);
      if (zoom >= 0.5) {
        // Further out the real canvas's resting dots are not there for the pointer.
        await expect.poll(() => dotSizes(page, "0")).toEqual(["10.0 x 10.0"]);
      }

      const row = await findUncoveredRow(page);
      await page.mouse.move(row.middle.x, row.middle.y);
      await expect.poll(() => tablesShowingDots(page)).toBe(1);
      await expect.poll(() => dotSizes(page, "1")).toEqual(["10.0 x 10.0"]);

      await page.mouse.move(row.rightDot.x, row.rightDot.y);
      await page.mouse.down();
      await page.mouse.move(row.rightDot.x + 30, row.rightDot.y + 20, { steps: 6 });
      await expect.poll(() => tablesShowingDots(page)).toBeGreaterThan(1);
      await expect.poll(() => dotSizes(page, "1")).toEqual(["10.0 x 10.0"]);
      await page.mouse.up();
    });
  }
}
