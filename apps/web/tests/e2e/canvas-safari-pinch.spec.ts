// A trackpad pinch as Safari reports it: gesture events with a running scale, where the other browsers
// send a wheel with Ctrl (CV-01.2). Dispatched here, since no test can pinch, so every browser runs it.
import { expect, test, type Page } from "@playwright/test";

import { card, openSample, sides } from "./canvas-behavior-pages";

/** Sends a pinch around a point, and answers how many of its events the page took for itself. */
function pinch(page: Page, at: { x: number; y: number }, scales: number[]): Promise<number> {
  return page.evaluate(
    ({ x, y, runningScales }) => {
      const target = document.elementFromPoint(x, y)!;
      const send = (name: string, scale: number) => {
        const gesture = new Event(name, { bubbles: true, cancelable: true });
        Object.assign(gesture, { scale, clientX: x, clientY: y });
        // False once the page prevented what the browser does: zoom the whole page.
        return target.dispatchEvent(gesture) ? 0 : 1;
      };
      let takenCount = send("gesturestart", 1);
      for (const scale of runningScales) {
        takenCount += send("gesturechange", scale);
      }
      return takenCount;
    },
    { x: at.x, y: at.y, runningScales: scales },
  );
}

for (const side of sides) {
  test(`CV-01.2 a pinch in Safari zooms the canvas around the pointer, up to 200% (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);
    const table = card(page, "users");
    const before = (await table.boundingBox())!;
    const pointer = { x: before.x + 20, y: before.y + 10 };
    const widthFactor = async () => ((await table.boundingBox())?.width ?? 0) / before.width;

    expect(await pinch(page, pointer, [1.1, 1.25])).toBe(3);
    await expect.poll(widthFactor).toBeCloseTo(1.25, 1);
    // The point under the pointer stays under it.
    const after = (await table.boundingBox())!;
    expect(Math.abs(after.x - (pointer.x - 20 * 1.25))).toBeLessThan(2);

    await pinch(page, pointer, [5]);
    // The preview opens fitted to the view, below 100%, so it can grow by more than twice.
    const openedZoom = before.width / 240;
    await expect.poll(widthFactor).toBeCloseTo(2 / openedZoom, 1);
  });
}
