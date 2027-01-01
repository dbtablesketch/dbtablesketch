// What a step of the zoom styles (#1557): a number on the canvas's outer element that changes with
// the zoom makes the browser style every table, line and column again, and that is most of a long
// frame while the view follows somebody (RT-08.7). The test counts the elements that the browser
// styles in ten small steps. Then it makes ten steps that do change such a number, as the canvas did
// before, so the log has both counts from the same machine, diagram and view.
import { expect, test, type Page } from "@playwright/test";

import { generateDiagram, openDiagramFile } from "../e2e/canvas-diagrams";
import { saveViewAt, type TraceEvent } from "./canvas-speed-pages";

const tableCount = 500;
const stepCount = 10;

/**
 * The largest share of what styling the whole canvas counts that a step may count. A step styles the
 * view, the minimap's frame, the zoom's label and the one table under the pointer, and the browser
 * may find another table under the pointer; a quarter leaves room for these in a view of some ten
 * tables, and none for a number that every table inherits.
 */
const largestShareOfWholeCanvas = 0.25;

/** Longer than the see-through dots wait for a zoom that stands still. */
const standingStillMilliseconds = 500;

/** The elements that the browser styles while the steps are made. */
async function styledElementsDuring(page: Page, makeSteps: () => Promise<void>): Promise<number> {
  const browser = page.context().browser()!;
  await browser.startTracing(page, { categories: ["devtools.timeline"] });
  await makeSteps();
  const { traceEvents } = JSON.parse((await browser.stopTracing()).toString("utf8")) as {
    traceEvents: TraceEvent[];
  };
  return traceEvents
    .filter(({ name }) => name === "UpdateLayoutTree")
    .reduce((sum, { args }) => sum + (args?.elementCount ?? 0), 0);
}

/** Makes steps of the zoom, one in each frame, and changes a number that everything inherits too. */
async function zoomInSteps(
  page: Page,
  stepsToMake: number,
  isStylingEverything: boolean,
): Promise<void> {
  await page.evaluate(
    async ({ steps, changesInheritedNumber }) => {
      const canvas = document.querySelector<HTMLElement>("[data-testid=diagram-canvas]")!;
      const box = canvas.getBoundingClientRect();
      const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      for (let step = 1; step <= steps; step++) {
        canvas.dispatchEvent(
          new WheelEvent("wheel", {
            bubbles: true,
            cancelable: true,
            ctrlKey: true,
            clientX: box.x + box.width / 2,
            clientY: box.y + box.height / 2,
            deltaY: -2,
          }),
        );
        if (changesInheritedNumber) {
          canvas.style.setProperty("--number-of-everything", String(performance.now()));
        }
        await nextFrame();
      }
      await nextFrame();
    },
    { steps: stepsToMake, changesInheritedNumber: isStylingEverything },
  );
}

/** The elements that one step of the zoom styles, on average over ten steps in ten frames. */
async function styledElementsPerStep(page: Page, isStylingEverything: boolean): Promise<number> {
  const styledElements = await styledElementsDuring(page, () =>
    zoomInSteps(page, stepCount, isStylingEverything),
  );
  return styledElements / stepCount;
}

/** The elements that one step styles together with what follows once the zoom stands still. */
const styledElementsUntilStill = (page: Page, isStylingEverything: boolean) =>
  styledElementsDuring(page, async () => {
    await zoomInSteps(page, 1, isStylingEverything);
    await page.waitForTimeout(standingStillMilliseconds);
  });

for (const zoom of [0.5, 1]) {
  test(`PF-01.5 a step of the zoom styles what it changes and not the whole canvas, from ${zoom * 100}% with 500 tables`, async ({
    page,
  }) => {
    const diagram = generateDiagram(tableCount);
    await saveViewAt(page, diagram.id, tableCount, zoom);
    await openDiagramFile(page, diagram);
    const canvas = page.getByTestId("diagram-canvas");
    const box = (await canvas.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    const scaleOfView = () =>
      page
        .locator(".svelte-flow__viewport")
        .evaluate((view) => new DOMMatrix(getComputedStyle(view).transform).a);
    await page.waitForTimeout(800);
    expect(await scaleOfView()).toBeCloseTo(zoom, 2);
    const drawnElements = await canvas.evaluate((element) => element.querySelectorAll("*").length);

    const ofSteps = await styledElementsPerStep(page, false);
    expect(await scaleOfView()).toBeGreaterThan(zoom * 1.15);
    await page.waitForTimeout(800);
    const ofWholeCanvas = await styledElementsPerStep(page, true);

    console.log(
      `A step of the zoom from ${zoom * 100}% styles ${ofSteps.toFixed(0)} elements, and ` +
        `${ofWholeCanvas.toFixed(0)} when everything inherits a number that changes with it; ` +
        `${drawnElements} are drawn`,
    );
    // The count does see the whole canvas when it is styled.
    expect(ofWholeCanvas).toBeGreaterThan(drawnElements / 4);
    expect(ofSteps).toBeLessThan(ofWholeCanvas * largestShareOfWholeCanvas);

    // Once the zoom stands still the see-through dots take their size, and only they are styled.
    await page.waitForTimeout(standingStillMilliseconds);
    const ofStandingStill = await styledElementsUntilStill(page, false);
    const ofStandingStillAndEverything = await styledElementsUntilStill(page, true);
    const dots = await canvas.locator(".column-dot").count();
    console.log(
      `One step and the zoom standing still after it styles ${ofStandingStill} elements, and ` +
        `${ofStandingStillAndEverything} when everything is styled once more; ${dots} are dots`,
    );
    // Were everything styled when the zoom stands still, this would be more than half.
    expect(ofStandingStill).toBeLessThan(ofStandingStillAndEverything / 2);
  });
}
