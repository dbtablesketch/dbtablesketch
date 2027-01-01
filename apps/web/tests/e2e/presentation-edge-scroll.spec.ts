// Drawing near an edge of the view while presenting, on both canvases (CV-01.4, CV-19): the view scrolls
// that way, with a drawing tool as with Move, and what is drawn or moved stays under the pointer.
import { expect, test, type Page } from "@playwright/test";

import {
  boxOf,
  card,
  emptyCanvasPoint,
  expectEdgeScrollSteps,
  openSample,
  sides,
  viewStepsPerFrame,
  waitFrames,
  waitUntilStill,
} from "./canvas-behavior-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

const bar = (page: Page) => page.getByRole("toolbar", { name: "Presentation tools" });
const pickTool = (page: Page, name: string) =>
  bar(page).getByRole("radio", { name, exact: true }).click();
const standsStill = [0, 0, 0, 0, 0, 0, 0, 0];

for (const side of sides) {
  test(`CV-01.4 drawing and moving a drawing at the view's edge scroll it 14 px a frame (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);
    await page.getByRole("button", { name: "Present", exact: true }).click();
    await expect(bar(page)).toBeVisible();
    await waitUntilStill(card(page, "users"));
    const canvasBox = await boxOf(page.getByRole("region", { name: "Diagram canvas" }));
    const edgeX = canvasBox.x + canvasBox.width - 20;
    const insideX = canvasBox.x + canvasBox.width - 120;
    const emptySpot = await emptyCanvasPoint(page);
    const start = { x: emptySpot.x + 60, y: emptySpot.y };
    const box = page.locator('[data-presentation-drawings] [data-drawing="box"]');

    await pickTool(page, "Box");
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(insideX, start.y + 60, { steps: 6 });
    expect(await viewStepsPerFrame(page, "products")).toEqual(standsStill);
    await page.mouse.move(edgeX, start.y + 60);
    expectEdgeScrollSteps(await viewStepsPerFrame(page, "products"), -14);
    await page.mouse.move(insideX, start.y + 60);
    await waitFrames(page, 2);
    expect(await viewStepsPerFrame(page, "products")).toEqual(standsStill);
    // Its first corner went along with the diagram, its other one is at the pointer.
    const drawn = await boxOf(box);
    expect(drawn.x).toBeLessThan(start.x - 50);
    expect(Math.abs(drawn.x + drawn.width - insideX)).toBeLessThan(6);
    await page.mouse.up();

    await pickTool(page, "Move drawings");
    const taken = { x: insideX - 20, y: start.y + 30 };
    await page.mouse.move(taken.x, taken.y);
    await page.mouse.down();
    await page.mouse.move(edgeX, taken.y, { steps: 6 });
    expectEdgeScrollSteps(await viewStepsPerFrame(page, "products"), -14);
    await page.mouse.move(taken.x, taken.y);
    await waitFrames(page, 2);
    const moved = await boxOf(box);
    expect(Math.abs(moved.x - drawn.x)).toBeLessThan(6);
    await page.mouse.up();
    // The release ends it, also at the edge.
    await page.mouse.move(edgeX, taken.y);
    expect(await viewStepsPerFrame(page, "products")).toEqual(standsStill);
  });
}
