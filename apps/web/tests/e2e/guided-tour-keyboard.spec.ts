// The guided tour for the keyboard, a screen reader and reduced motion (NV-10.6), and that no other page
// loads its code. The words of each step and where it stands: guided-tour-steps.spec.ts.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { pressTab } from "./browser-abilities";
import { whenPrefetched } from "./agent-tools-pages";
import {
  expectStepAtItsControl,
  expectTourPage,
  stepTitles,
  tourBubble,
  tourButton,
  tourEnd,
} from "./guided-tour-pages";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";
import { chooseTemplate } from "./start-page-pages";

const stepTotal = 9;
/** How many steps one axe test looks at: all of them in one come close to its time limit. */
const stepsInAxeTest = 3;

/**
 * A collapsed table of the editor behind the tour: it shows "9 cols" and is named "9 columns", which axe
 * finds on every canvas with such a table, and not only here.
 */
const collapsedTable = ".svelte-flow__node-table-collapsed";

async function openTour(page: Page): Promise<void> {
  await page.goto(`${basePath}/tour`);
  await expectTourPage(page);
}

/** The step has the focus, and a screen reader says its title, its number and its text. */
async function expectStepReadOut(page: Page, stepIndex: number): Promise<void> {
  const bubble = tourBubble(page);
  await expect(bubble).toBeFocused();
  await expect(bubble).toHaveRole("dialog");
  await expect(bubble).toHaveAccessibleName(stepTitles[stepIndex] ?? "");
  await expect(bubble).toHaveAccessibleDescription(
    new RegExp(`^${stepIndex + 1} of ${stepTotal} \\S.+\\.$`),
  );
}

const focusedRegion = (page: Page) =>
  page.evaluate(
    () =>
      document.activeElement?.closest("[data-editor-region]")?.getAttribute("data-editor-region") ??
      null,
  );

test("NV-10.6 the whole tour goes by keyboard, and each step takes the focus and is read out with its number", async ({
  page,
}) => {
  await openTour(page);
  for (let stepIndex = 0; stepIndex < stepTotal; stepIndex++) {
    await expectStepReadOut(page, stepIndex);
    // Back from the bubble itself is its last button: Next, and Finish at the last step.
    await pressTab(page, "backward");
    await expect(tourButton(page, stepIndex === stepTotal - 1 ? "Finish" : "Next")).toBeFocused();
    await page.keyboard.press("Enter");
  }

  const title = tourEnd(page).getByRole("heading", { name: "Ready for your own diagram?" });
  await expect(title).toBeFocused();
  await pressTab(page);
  await expect(tourEnd(page).getByRole("link", { name: "Go to the start page" })).toBeFocused();
  await pressTab(page);
  await expect(tourEnd(page).getByRole("button", { name: "New diagram" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "New diagram" })).toBeVisible();
});

test("NV-10.6 Tab stays among the step's buttons, both ways", async ({ page }) => {
  await openTour(page);
  await page.keyboard.press("ArrowRight");
  await expectStepReadOut(page, 1);
  for (const name of ["Skip tour", "Back", "Next", "Skip tour"]) {
    await pressTab(page);
    await expect(tourButton(page, name)).toBeFocused();
  }
  for (const name of ["Next", "Back", "Skip tour"]) {
    await pressTab(page, "backward");
    await expect(tourButton(page, name)).toBeFocused();
  }
  await page.keyboard.press("Enter");
  await expect(tourEnd(page)).toBeVisible();
});

test("NV-10.6 F6 leaves the step for the editor and comes back to it", async ({ page }) => {
  await openTour(page);
  await expect(tourBubble(page)).toBeFocused();
  await page.keyboard.press("F6");
  await expect.poll(() => focusedRegion(page)).toBe("top-bar");
  await page.keyboard.press("Shift+F6");
  await expectStepReadOut(page, 0);
  await page.keyboard.press("Shift+F6");
  await expect.poll(() => focusedRegion(page)).toBe("status-bar");
  await page.keyboard.press("F6");
  await expectStepReadOut(page, 0);

  // From the editor Escape still skips.
  await page.keyboard.press("F6");
  await page.keyboard.press("Escape");
  await expect(tourEnd(page)).toBeVisible();
});

test("NV-10.6 with reduced motion no step moves: the canvas is at its place at once, and nothing fades", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await openTour(page);
  // Each place the canvas, the bubble and the lit area are drawn at, from here on.
  await page.evaluate(() => {
    const noted = window as unknown as { canvasPlaces: string[]; runningAnimations: string[] };
    noted.canvasPlaces = [];
    noted.runningAnimations = [];
    const canvas = document.querySelector<HTMLElement>(".svelte-flow__viewport");
    function noteFrame() {
      const place = canvas?.style.transform ?? "";
      if (noted.canvasPlaces.at(-1) !== place) {
        noted.canvasPlaces.push(place);
      }
      for (const element of document.querySelectorAll(
        "[data-tour-step], [data-tour-lit-area], [data-slot=dialog-content]",
      )) {
        for (const animation of element.getAnimations()) {
          noted.runningAnimations.push(`${element.getAttributeNames().join(" ")} ${animation.id}`);
        }
      }
      requestAnimationFrame(noteFrame);
    }
    noteFrame();
  });
  const takeCanvasPlaces = () =>
    page.evaluate(
      () =>
        (window as unknown as { canvasPlaces: string[] }).canvasPlaces.splice(0, Infinity).length,
    );

  for (let stepIndex = 0; stepIndex < stepTotal; stepIndex++) {
    await expectStepAtItsControl(page, stepIndex, stepTotal);
    // Longer than a glide takes, so its frames would be among the places.
    await page.waitForTimeout(500);
    expect(await takeCanvasPlaces(), `the step ${stepIndex + 1}`).toBeLessThanOrEqual(2);
    await tourButton(page, stepIndex === stepTotal - 1 ? "Finish" : "Next").click();
  }
  await expect(tourEnd(page)).toBeVisible();
  await page.waitForTimeout(300);
  expect(
    await page.evaluate(
      () => (window as unknown as { runningAnimations: string[] }).runningAnimations,
    ),
  ).toEqual([]);
});

for (const width of [360, 1440]) {
  for (let firstStep = 0; firstStep < stepTotal; firstStep += stepsInAxeTest) {
    const stepAfter = Math.min(firstStep + stepsInAxeTest, stepTotal);
    test(`NV-10.6 axe finds no violations on the steps ${firstStep + 1} to ${stepAfter} in both themes at ${width} px`, async ({
      page,
    }) => {
      // Six looks at a page with an editor on it, and two more at the tour's end.
      test.slow();
      await page.setViewportSize({ width, height: 800 });
      await openTour(page);
      for (let stepIndex = 0; stepIndex < stepAfter; stepIndex++) {
        await expectStepAtItsControl(page, stepIndex, stepTotal);
        if (stepIndex >= firstStep) {
          await expectNoAxeViolationsInBothThemes(
            page,
            `the step "${stepTitles[stepIndex]}"`,
            false,
            collapsedTable,
          );
        }
        await tourButton(page, stepIndex === stepTotal - 1 ? "Finish" : "Next").click();
      }
      if (stepAfter === stepTotal) {
        await expect(tourEnd(page)).toBeVisible();
        await expectNoAxeViolationsInBothThemes(page, "the end of the tour", false, collapsedTable);
      }
    });
  }
}

test("NV-10.6 the start page and the editor load no file with the tour's code, which comes with its page", async ({
  page,
}) => {
  const readingScripts: Promise<{ path: string; hasTour: boolean }>[] = [];
  page.on("response", (response) => {
    const { pathname } = new URL(response.url());
    if (pathname.endsWith(".js") && response.ok()) {
      readingScripts.push(
        response.text().then((text) => ({
          path: pathname,
          hasTour: text.includes("data-tour-step"),
        })),
      );
    }
  });
  const scriptsWithTour = async () =>
    (await Promise.all(readingScripts)).filter(({ hasTour }) => hasTour).map(({ path }) => path);

  await page.goto(`${basePath}/`);
  await chooseTemplate(page, "Blog");
  await whenPrefetched(page);
  expect(readingScripts.length).toBeGreaterThan(0);
  expect(await scriptsWithTour()).toEqual([]);

  await openTour(page);
  expect((await scriptsWithTour()).length).toBeGreaterThan(0);
});
