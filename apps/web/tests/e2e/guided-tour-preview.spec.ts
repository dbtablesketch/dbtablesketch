// The guided tour in the design preview (NV-10): `/d/online-shop?show=tour`, `?show=tour-end`, and the
// card on the start page's preview. `&sharing` adds the step that only a server has. The pictures are to
// look at: CI keeps them for a day (ci.yml, e2e), and they are compared with nothing.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";

const stepTitles = [
  "The Tables list",
  "The canvas",
  "A relationship",
  "The Inspector",
  "The same diagram as code",
  "Import a schema",
  "Export the diagram",
  "Issues",
  "Saving",
  "Share it",
];
/** What each step points at; on a screen without the save status, saving is in the File menu. */
const stepStops = [
  "tables",
  "canvas",
  "relationship",
  "inspector",
  "code",
  "file-menu",
  "file-menu",
  "issues",
  "saving",
  "sharing",
];
const layoutKey = "dbtablesketch.editor-layout";

const bubble = (page: Page) => page.locator("[data-tour-step]");
const litArea = (page: Page) => page.locator("[data-tour-lit-area]");
const end = (page: Page) => page.getByRole("dialog", { name: "Ready for your own diagram?" });
const tourButton = (page: Page, name: string) => bubble(page).getByRole("button", { name });

async function openTour(page: Page, more = ""): Promise<void> {
  await page.goto(`${basePath}/d/online-shop?show=tour${more}`);
  await expectStep(page, 0, more === "&sharing" ? 10 : 9);
}

async function expectStep(page: Page, stepIndex: number, stepTotal = 9): Promise<void> {
  await expect(bubble(page).getByRole("heading")).toHaveText(stepTitles[stepIndex] ?? "");
  await expect(bubble(page)).toContainText(`${stepIndex + 1} of ${stepTotal}`);
  await expect(litArea(page)).toBeVisible();
}

/** How the lit area lies to the step's control and to the bubble, read in one go. */
function measureStep(page: Page, stop: string) {
  return page.evaluate((stopName) => {
    const boxOf = (element: Element) => element.getBoundingClientRect();
    const doOverlap = (one: DOMRect, other: DOMRect) =>
      one.left <= other.right &&
      one.right >= other.left &&
      one.top <= other.bottom &&
      one.bottom >= other.top;
    const bubbleElement = document.querySelector("[data-tour-step]");
    const litElement = document.querySelector("[data-tour-lit-area]");
    if (!bubbleElement || !litElement) {
      return null;
    }
    const bubbleBox = boxOf(bubbleElement);
    const litBox = boxOf(litElement);
    const isControlLit = [...document.querySelectorAll(`[data-tour-stop="${stopName}"]`)]
      .map(boxOf)
      .filter((box) => box.width > 0 || box.height > 0)
      .some(
        (box) =>
          doOverlap(box, litBox) &&
          litBox.left <= Math.max(box.left, 0) + 1 &&
          litBox.top <= Math.max(box.top, 0) + 1,
      );
    return {
      isControlLit,
      isBubbleOverControl: doOverlap(bubbleBox, litBox),
      isBubbleInWindow:
        bubbleBox.left >= 0 &&
        bubbleBox.top >= 0 &&
        bubbleBox.right <= innerWidth &&
        bubbleBox.bottom <= innerHeight,
    };
  }, stop);
}

for (const viewport of [
  { width: 360, height: 740 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
]) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`NV-10.4 every step stands beside its control at ${viewport.width} px, ${colorScheme}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await openTour(page, "&sharing");
      for (const [stepIndex, stop] of stepStops.entries()) {
        await expectStep(page, stepIndex, 10);
        const shownStop = stop === "saving" && viewport.width < 1024 ? "file-menu" : stop;
        await expect
          .poll(() => measureStep(page, shownStop), { message: `the step ${stop}` })
          .toEqual({ isControlLit: true, isBubbleOverControl: false, isBubbleInWindow: true });
        await page.screenshot({
          path: `test-results/pictures/tour-${stepIndex + 1}-${stop}-${viewport.width}-${colorScheme}.png`,
          animations: "disabled",
        });
        if (stepIndex < stepStops.length - 1) {
          await tourButton(page, "Next").click();
        }
      }
      await expect(tourButton(page, "Next")).toHaveCount(0);
      await tourButton(page, "Finish").click();
      await expect(end(page)).toBeVisible();
      await expect(bubble(page)).toHaveCount(0);
      await page.screenshot({
        path: `test-results/pictures/tour-end-${viewport.width}-${colorScheme}.png`,
        animations: "disabled",
      });
    });
  }
}

test("NV-10.5 the arrow keys go back and forth, and the first step has no Back", async ({
  page,
}) => {
  await openTour(page);
  await expect(bubble(page)).toBeFocused();
  await expect(tourButton(page, "Back")).toHaveCount(0);
  await page.keyboard.press("ArrowLeft");
  await expectStep(page, 0);
  await page.keyboard.press("ArrowRight");
  await expectStep(page, 1);
  await expect(bubble(page)).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expectStep(page, 2);
  await page.keyboard.press("ArrowLeft");
  await expectStep(page, 1);
  await tourButton(page, "Back").click();
  await expectStep(page, 0);
});

test("NV-10.5 Escape closes an open menu first and skips the tour then", async ({ page }) => {
  await openTour(page);
  await page.getByRole("button", { name: "File", exact: true }).click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expectStep(page, 0);
  await page.keyboard.press("Escape");
  await expect(end(page)).toBeVisible();
  await expect(end(page).getByRole("button", { name: "New diagram" })).toBeVisible();
  await end(page).getByRole("link", { name: "Go to the start page" }).click();
  await expect(page).toHaveURL(new RegExp(`${basePath}/$`));
});

test("NV-10.5 Skip tour ends it, and the next time it begins at the first step", async ({
  page,
}) => {
  await openTour(page);
  await tourButton(page, "Next").click();
  await expectStep(page, 1);
  await tourButton(page, "Skip tour").click();
  await expect(end(page)).toBeVisible();
  await page.reload();
  await expectStep(page, 0);
});

test("NV-10.4 a step puts the editor back as it was, and the browser keeps nothing of it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openTour(page);
  const layoutBefore = await page.evaluate((key) => localStorage.getItem(key), layoutKey);
  const inspectorTab = page.getByRole("tab", { name: "Inspector" });
  const codePane = page.locator('[data-editor-region="code"]');
  for (const stepIndex of [1, 2, 3]) {
    await tourButton(page, "Next").click();
    await expectStep(page, stepIndex);
  }
  await expect(inspectorTab).toHaveAttribute("aria-selected", "true");
  await tourButton(page, "Next").click();
  await expectStep(page, 4);
  await expect(codePane).toBeVisible();
  await expect(inspectorTab).toHaveAttribute("aria-selected", "false");
  await tourButton(page, "Next").click();
  await expectStep(page, 5);
  await expect(codePane).toHaveCount(0);
  expect(await page.evaluate((key) => localStorage.getItem(key), layoutKey)).toBe(layoutBefore);
});

test("NV-10.5 the end offers a new diagram and the start page", async ({ page }) => {
  await page.goto(`${basePath}/d/online-shop?show=tour-end`);
  await expect(end(page)).toBeVisible();
  await expect(bubble(page)).toHaveCount(0);
  await expectNoAxeViolationsInBothThemes(page, "the end of the tour");
});

test("NV-10.1 the card on the start page's preview starts the tour or goes away", async ({
  page,
}) => {
  const card = page.getByRole("region", { name: "New here? Take the tour" });
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(`${basePath}/design-preview/places/first-time`);
  await expect(card).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await expectNoAxeViolationsInBothThemes(page, "the tour's card");
  await page.screenshot({ path: "test-results/pictures/tour-card-360.png" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: "test-results/pictures/tour-card-1440.png" });
  await card.getByRole("button", { name: "No thanks" }).click();
  await expect(card).toHaveCount(0);
  await page.reload();
  await card.getByRole("button", { name: "Start the tour" }).click();
  await expectStep(page, 0);
});
