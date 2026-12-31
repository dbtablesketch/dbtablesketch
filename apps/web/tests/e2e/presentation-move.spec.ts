// Moving drawings while presenting, on both canvases (CV-20.12): the Move tool drags any drawing to
// another place, the diagram stays as it is, and a drag where no drawing is pans.
import { expect, test, type Locator, type Page } from "@playwright/test";

import {
  boxOf,
  card,
  emptyCanvasPoint,
  openSample,
  sides,
  waitUntilStill,
} from "./canvas-behavior-pages";

type ScreenPoint = { x: number; y: number };

const bar = (page: Page) => page.getByRole("toolbar", { name: "Presentation tools" });
const pickTool = (page: Page, name: string) =>
  bar(page).getByRole("radio", { name, exact: true }).click();
const drawings = (page: Page, kind: string) =>
  page.locator(`[data-presentation-drawings] [data-drawing="${kind}"]`);
const modifier = process.platform === "darwin" ? "Meta" : "Control";

async function present(page: Page) {
  await page.getByRole("button", { name: "Present", exact: true }).click();
  await expect(bar(page)).toBeVisible();
  await waitUntilStill(card(page, "users"));
}

/**
 * Where the tests draw: over 40 pixels from the edges of the view, where the design preview scrolls
 * during a drag.
 */
async function drawingPoint(page: Page): Promise<ScreenPoint> {
  const { x, y } = await emptyCanvasPoint(page);
  return { x: x + 60, y };
}

async function dragFrom(page: Page, start: ScreenPoint, dx: number, dy: number) {
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + dx / 2, start.y + dy / 2, { steps: 6 });
  await page.mouse.move(start.x + dx, start.y + dy, { steps: 6 });
  await page.mouse.up();
}

async function centerOf(locator: Locator): Promise<ScreenPoint> {
  const box = await boxOf(locator);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Waits until an element stands about (dx, dy) from where it was. */
async function expectMovedBy(locator: Locator, before: ScreenPoint, dx: number, dy: number) {
  await expect
    .poll(async () => {
      const box = await boxOf(locator);
      return Math.abs(box.x - before.x - dx) <= 2 && Math.abs(box.y - before.y - dy) <= 2;
    })
    .toBe(true);
}

const cursorAt = (page: Page, point: ScreenPoint) =>
  page.evaluate(({ x, y }) => {
    const element = document.elementFromPoint(x, y)!;
    const layer = getComputedStyle(element, "::before");
    const hasLayer = layer.content !== "none" && layer.position === "absolute";
    return (hasLayer ? layer : getComputedStyle(element)).cursor;
  }, point);

for (const side of sides) {
  test.describe(`moving drawings (${side})`, () => {
    test("CV-20.12 Move drags a pen stroke, a highlighter stroke, an arrow and a box", async ({
      page,
    }) => {
      await openSample(page, side);
      await present(page);
      const cardBefore = await boxOf(card(page, "users"));
      const start = await drawingPoint(page);
      for (const [toolName, kind] of [
        ["Pen", "pen"],
        ["Highlighter", "highlighter"],
        ["Arrow", "arrow"],
        ["Box", "box"],
      ] as const) {
        await pickTool(page, toolName);
        await dragFrom(page, start, 80, 40);
        const drawing = drawings(page, kind);
        await expect(drawing).toHaveCount(1);
        await pickTool(page, "Move drawings");
        const before = await boxOf(drawing);
        await dragFrom(page, await centerOf(drawing), 50, 70);
        await expectMovedBy(drawing, before, 50, 70);
        await bar(page).getByRole("button", { name: "Clear all drawings" }).click();
        await expect(drawing).toHaveCount(0);
      }
      await expectMovedBy(card(page, "users"), cardBefore, 0, 0);
    });

    test("CV-20.12 Move drags a text, and one undo puts it back", async ({ page }) => {
      await openSample(page, side);
      await present(page);
      const start = await drawingPoint(page);
      await pickTool(page, "Text");
      await page.mouse.click(start.x, start.y);
      await page.keyboard.type("Orders");
      await page.keyboard.press("Enter");
      const text = drawings(page, "text");
      await expect(text).toHaveCount(1);
      await pickTool(page, "Move drawings");
      const before = await boxOf(text);
      await dragFrom(page, await centerOf(text), 60, 50);
      await expectMovedBy(text, before, 60, 50);
      await expect(text).toHaveText(/Orders/);
      await page.keyboard.press(`${modifier}+z`);
      await expectMovedBy(text, before, 0, 0);
      await page.keyboard.press(`${modifier}+Shift+z`);
      await expectMovedBy(text, before, 60, 50);
    });

    test("CV-20.12 where no drawing is, Move pans, and its pointer says what it would do", async ({
      page,
    }) => {
      await openSample(page, side);
      await present(page);
      const start = await drawingPoint(page);
      await pickTool(page, "Box");
      await dragFrom(page, start, 80, 40);
      const box = drawings(page, "box");
      await expect(box).toHaveCount(1);
      await pickTool(page, "Move drawings");
      const inside = await centerOf(box);
      await page.mouse.move(inside.x, inside.y, { steps: 3 });
      await expect.poll(() => cursorAt(page, inside)).toBe("move");
      const boxBefore = await boxOf(box);
      const outside = { x: boxBefore.x - 24, y: boxBefore.y - 24 };
      await page.mouse.move(outside.x, outside.y, { steps: 3 });
      await expect.poll(() => cursorAt(page, outside)).toBe("default");
      const cardBefore = await boxOf(card(page, "users"));
      await dragFrom(page, outside, 40, 30);
      await expectMovedBy(card(page, "users"), cardBefore, 40, 30);
      await expectMovedBy(box, boxBefore, 40, 30);
    });
  });
}
