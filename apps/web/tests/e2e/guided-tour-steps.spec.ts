// Every step of the guided tour at its control on the real editor (NV-10.4), and its ways forth, back and
// out (NV-10.5), in the static build. On a server: tests/server/guided-tour-steps.spec.ts.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { tableCount } from "./canvas-behavior-pages";
import { canvasViewport } from "./canvas-diagrams";
import {
  expectStepAtItsControl,
  expectTourPage,
  measureStep,
  tourBubble,
  tourButton,
  tourEnd,
  tourLitArea,
} from "./guided-tour-pages";
import { chooseMenuItem } from "./saving-editor-pages";

const stepTotal = 9;
const relationshipStep = 2;
const codeStep = 4;

async function openTour(page: Page): Promise<void> {
  await page.goto(`${basePath}/tour`);
  await expectTourPage(page);
}

/** Presses Next until this step is shown. */
async function goToStep(page: Page, stepIndex: number): Promise<void> {
  for (let nextIndex = 1; nextIndex <= stepIndex; nextIndex++) {
    await tourButton(page, "Next").click();
    await expect(tourBubble(page)).toContainText(`${nextIndex + 1} of ${stepTotal}`);
  }
}

/** The panels and tabs that are open, the views that are on the page, and where the canvas is. */
async function readEditor(page: Page) {
  const openTabs = await page
    .getByRole("tab", { selected: true })
    .evaluateAll((tabs) => tabs.map((tab) => tab.id));
  const regions = await page
    .locator("[data-editor-region]")
    .evaluateAll((elements) =>
      elements.map((element) => element.getAttribute("data-editor-region")),
    );
  const { x, y, zoom } = await canvasViewport(page);
  return { openTabs, regions, x: Math.round(x), y: Math.round(y), zoom: zoom.toFixed(3) };
}

/** As `readEditor`, once the view has stopped moving. */
async function readEditorAtRest(page: Page) {
  let last = await readEditor(page);
  await expect
    .poll(
      async () => {
        const now = await readEditor(page);
        const isSame = JSON.stringify(now) === JSON.stringify(last);
        last = now;
        return isSame;
      },
      { intervals: [200] },
    )
    .toBe(true);
  return last;
}

for (const viewport of [
  { width: 360, height: 740 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
]) {
  test(`NV-10.4 every step is at its control at ${viewport.width} px, and leaves the editor as it was`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await openTour(page);
    await goToStep(page, 1);
    await tourButton(page, "Next").click();
    await tourButton(page, "Back").click();
    await tourButton(page, "Back").click();
    for (let stepIndex = 0; stepIndex < stepTotal; stepIndex++) {
      await expectStepAtItsControl(page, stepIndex, stepTotal);
      await tourButton(page, stepIndex === stepTotal - 1 ? "Finish" : "Next").click();
    }
    await expect(tourEnd(page)).toBeVisible();
    await tourEnd(page).getByRole("button", { name: "Close" }).click();
    const editorAfter = await readEditorAtRest(page);

    // The tour skipped at once leaves the editor as it opens.
    await openTour(page);
    await tourButton(page, "Skip tour").click();
    await tourEnd(page).getByRole("button", { name: "Close" }).click();
    await expect.poll(() => readEditor(page)).toEqual(editorAfter);
  });
}

test("NV-10.4 the code editor is open at its step and closed after it", async ({ page }) => {
  await openTour(page);
  await goToStep(page, codeStep);
  await expect(page.locator('[data-editor-region="code"] .cm-content')).toContainText("Table");
  await expectStepAtItsControl(page, codeStep, stepTotal);
  await tourButton(page, "Next").click();
  await expect(page.locator('[data-editor-region="code"]')).toHaveCount(0);
});

test("NV-10.4 the lit area follows its control when the canvas is moved and the window resized", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openTour(page);
  await goToStep(page, relationshipStep);
  await expectStepAtItsControl(page, relationshipStep, stepTotal);
  const litBefore = await tourLitArea(page).boundingBox();

  const canvas = page.locator('[data-editor-region="canvas"]');
  const canvasBox = await canvas.boundingBox();
  await page.mouse.move((canvasBox?.x ?? 0) + 30, (canvasBox?.y ?? 0) + 300);
  await page.mouse.wheel(0, 40);
  await expect.poll(async () => (await tourLitArea(page).boundingBox())?.y).not.toBe(litBefore?.y);
  await expectStepAtItsControl(page, relationshipStep, stepTotal);

  await page.setViewportSize({ width: 1300, height: 700 });
  await expectStepAtItsControl(page, relationshipStep, stepTotal);
});

test("NV-10.4 with every table deleted the step about a relationship points at the canvas", async ({
  page,
}) => {
  await openTour(page);
  await goToStep(page, relationshipStep);
  await chooseMenuItem(page, "Edit", /^Select all/);
  // By the menu too: the Delete key does nothing while the focus is on the menu's button.
  await chooseMenuItem(page, "Edit", /^Delete/);
  await expect(tableCount(page)).toContainText("0 tables");
  await expect
    .poll(() => measureStep(page, "canvas"))
    .toEqual({ isControlLit: true, isBubbleOverControl: false, isBubbleInWindow: true });
  await tourButton(page, "Next").click();
  await expectStepAtItsControl(page, relationshipStep + 1, stepTotal);
});

test("NV-10.5 Back and the arrow keys go through the steps, and only the first has no Back", async ({
  page,
}) => {
  await openTour(page);
  await expect(tourButton(page, "Back")).toHaveCount(0);
  await expect(tourButton(page, "Skip tour")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expectStepAtItsControl(page, 1, stepTotal);
  await expect(tourButton(page, "Skip tour")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expectStepAtItsControl(page, 2, stepTotal);
  await page.keyboard.press("ArrowLeft");
  await expectStepAtItsControl(page, 1, stepTotal);
  await tourButton(page, "Back").click();
  await expectStepAtItsControl(page, 0, stepTotal);
});

test("NV-10.5 Escape skips at any step, and the tour begins at the first one the next time", async ({
  page,
}) => {
  await openTour(page);
  await goToStep(page, codeStep);
  await page.keyboard.press("Escape");
  await expect(tourBubble(page)).toHaveCount(0);
  await expect(tourLitArea(page)).toHaveCount(0);
  await expect(page.locator('[data-editor-region="code"]')).toHaveCount(0);
  await tourEnd(page).getByRole("link", { name: "Go to the start page" }).click();
  await expect(page).toHaveURL(`${basePath}/`);
  await openTour(page);
});

test("NV-10.5 finished, the tour offers a new diagram, and it begins at the first step the next time", async ({
  page,
}) => {
  await openTour(page);
  await goToStep(page, stepTotal - 1);
  await tourButton(page, "Finish").click();
  await tourEnd(page).getByRole("button", { name: "New diagram" }).click();
  await expect(page.getByRole("dialog", { name: "New diagram" })).toBeVisible();
  await openTour(page);
});
