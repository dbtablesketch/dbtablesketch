// The pointer over both canvases: while presenting it looks like the chosen tool (CV-20.10), and with
// the Select tool it is an arrow on the empty canvas. Svelte Flow has its own cursor on a layer over
// the pane, `::before`, which no rule for elements reaches, so the tests ask what the pointer meets.
import { expect, test, type Page } from "@playwright/test";

import {
  boxOf,
  card,
  emptyCanvasPoint,
  openSample,
  type Side,
  sides,
  waitUntilStill,
} from "./canvas-behavior-pages";

type ScreenPoint = { x: number; y: number };

const bar = (page: Page) => page.getByRole("toolbar", { name: "Presentation tools" });

/** The cursor the browser shows at a point: that of the layer over the element, when it has one. */
const cursorAt = (page: Page, point: ScreenPoint) =>
  page.evaluate(({ x, y }) => {
    const element = document.elementFromPoint(x, y)!;
    const layer = getComputedStyle(element, "::before");
    const hasLayer = layer.content !== "none" && layer.position === "absolute";
    return (hasLayer ? layer : getComputedStyle(element)).cursor;
  }, point);

/** While the canvas is dragged the browser shows the cursor of what holds the pointer. */
const cursorWhileDragged = (page: Page, side: Side) =>
  page.evaluate(
    (isPreview) =>
      isPreview
        ? getComputedStyle(document.querySelector(".presentation-cursor")!).cursor
        : getComputedStyle(document.querySelector(".svelte-flow__pane")!, "::before").cursor,
    side === "preview",
  );

const cursorByTool: [toolName: string, cursor: RegExp][] = [
  ["Laser pointer", /^none$/],
  ["Pan", /^grab$/],
  ["Move drawings", /^default$/],
  ["Pen", /^url\("data:image\/svg\+xml,.+"\) 2 22, crosshair$/],
  ["Highlighter", /^url\("data:image\/svg\+xml,.+"\) 3 20, crosshair$/],
  ["Arrow", /^crosshair$/],
  ["Box", /^crosshair$/],
  ["Text", /^text$/],
  ["Eraser", /^url\("data:image\/svg\+xml,.+"\) 7 20, crosshair$/],
];

for (const side of sides) {
  test.describe(`the pointer over the canvas (${side})`, () => {
    test("CV-20.10 while presenting it looks like the chosen tool, on the canvas and on a table", async ({
      page,
    }) => {
      await openSample(page, side);
      await page.getByRole("button", { name: "Present", exact: true }).click();
      await expect(bar(page)).toBeVisible();
      await waitUntilStill(card(page, "users"));
      const emptyPoint = await emptyCanvasPoint(page);
      const table = await boxOf(card(page, "users"));
      const tablePoint = { x: table.x + table.width / 2, y: table.y + table.height / 2 };
      const cursors: string[] = [];
      for (const [toolName, cursor] of cursorByTool) {
        await bar(page).getByRole("radio", { name: toolName, exact: true }).click();
        await expect.poll(() => cursorAt(page, emptyPoint), toolName).toMatch(cursor);
        expect(await cursorAt(page, tablePoint), `${toolName} on a table`).toMatch(cursor);
        cursors.push(await cursorAt(page, emptyPoint));
      }
      // Only Arrow and Box, which both draw from corner to corner, look the same.
      expect(new Set(cursors).size).toBe(cursorByTool.length - 1);
    });

    test("CV-20.10 dragging the canvas closes the hand of Pan and leaves the laser's pointer hidden", async ({
      page,
    }) => {
      await openSample(page, side);
      await page.getByRole("button", { name: "Present", exact: true }).click();
      await waitUntilStill(card(page, "users"));
      for (const [toolName, cursor] of [
        ["Laser pointer", "none"],
        ["Pan", "grabbing"],
      ] as const) {
        await bar(page).getByRole("radio", { name: toolName, exact: true }).click();
        const start = await emptyCanvasPoint(page);
        const end = { x: start.x + 40, y: start.y + 20 };
        await page.mouse.move(start.x, start.y);
        await page.mouse.down();
        await page.mouse.move(end.x, end.y, { steps: 4 });
        await expect.poll(() => cursorWhileDragged(page, side), toolName).toBe(cursor);
        await page.mouse.up();
      }
    });

    test("CV-17.3 the empty canvas has an arrow with the Select tool and a hand with Pan", async ({
      page,
    }) => {
      await openSample(page, side);
      const point = await emptyCanvasPoint(page);
      expect(await cursorAt(page, point)).toMatch(/^(auto|default)$/);
      await page.keyboard.down(" ");
      await expect.poll(() => cursorAt(page, point)).toBe("grab");
      await page.keyboard.up(" ");
      await expect.poll(() => cursorAt(page, point)).toMatch(/^(auto|default)$/);
      await page.getByRole("button", { name: "Pan", exact: true }).click();
      await expect.poll(() => cursorAt(page, point)).toBe("grab");
      await page.getByRole("button", { name: "Select", exact: true }).click();
      await expect.poll(() => cursorAt(page, point)).toMatch(/^(auto|default)$/);
    });
  });
}
