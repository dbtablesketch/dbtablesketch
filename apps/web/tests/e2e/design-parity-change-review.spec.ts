// The design preview's review of changes, pixel for pixel, light and dark (PR-03.1): what it marks as
// changed and removed looks as it does in compare mode, whose look is proven on the real editor
// (design-parity-version-compare.spec.ts). Both change the same column of the online shop's users,
// remove the same one, and remove the same table. What is added and what stays the same look
// different on purpose, so the table of users is compared part by part. The real editor's review of the
// same changes is held against the preview's as a whole screen.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { previewChanges } from "../../src/lib/features/design-preview/preview-change-operations.ts";
import { expectReview, handOverChanges, reviewRow, showLayoutChanges } from "./change-review-pages";
import {
  compareElements,
  expectNoDifferences,
  openFixtureFile,
  parityPageOptions,
  themes,
  type Comparison,
} from "./design-parity-pages";
import { withoutFileSystemAccess } from "./diagram-files";
import { compareView, expectComparison, listRow } from "./version-compare-pages";

test.use(parityPageOptions);

/** The pointer is away and the fonts are loaded; both canvases are drawn afresh at their place. */
async function settle(page: Page, screen: string): Promise<void> {
  await page.mouse.move(0, 0);
  await page.evaluate(async (screenSelector) => {
    await document.fonts.ready;
    const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const canvasArea = document.querySelector<HTMLElement>(`${screenSelector} main`)!;
    canvasArea.style.contentVisibility = "hidden";
    await nextFrame();
    await nextFrame();
    canvasArea.style.contentVisibility = "";
    await nextFrame();
  }, screen);
  await page.waitForTimeout(400);
}

/** Tables start at whole pixels at 100%, so both pages draw the same pixels. */
async function zoomToFullSize(page: Page): Promise<void> {
  await page.keyboard.press("ControlOrMeta+0");
}

for (const theme of themes) {
  test(`PR-03.1 changed and removed objects look as in compare mode in the ${theme} theme`, async ({
    page: review,
    context,
  }, testInfo) => {
    test.setTimeout(120_000);
    const compared = await context.newPage();
    for (const page of [review, compared]) {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    }
    await review.goto(`${basePath}/d/online-shop?show=changes`);
    await expectReview(review, "Add wishlists");
    await compared.goto(`${basePath}/d/online-shop?compare=first-draft`);
    await expectComparison(compared, "First draft");
    for (const page of [review, compared]) {
      // The grid's lines keep their place on the screen, not on the diagram, and show through a
      // table's edge; the whole canvas is compared with them elsewhere.
      await page.addStyleTag({
        content: ".blueprint-grid { background-image: none !important; }",
      });
    }

    const comparisons: Comparison[] = [];
    for (const [rowText, parts] of [
      [
        "email_address",
        [
          '[data-table-node="users"] > .table-header',
          '[data-column-row="users.email"]',
          '[data-column-row="users.phone"]',
        ],
      ],
      ["archived_orders", ['[data-table-node="archived_orders"]']],
    ] as const) {
      await review.bringToFront();
      await zoomToFullSize(review);
      await reviewRow(review, rowText).first().getByRole("button").click();
      await settle(review, "[data-change-review]");
      await compared.bringToFront();
      await zoomToFullSize(compared);
      await compareView(compared, "List").click();
      await listRow(compared, rowText)
        .first()
        .getByRole("button", { name: /^Show on canvas/ })
        .click();
      await settle(compared, "[data-compare-mode]");
      for (const part of parts) {
        const reviewPart = `[data-change-review] ${part}`;
        const comparedPart = `[data-compare-mode] ${part}`;
        await expect(review.locator(reviewPart)).toBeInViewport();
        await expect(compared.locator(comparedPart)).toBeInViewport();
        comparisons.push(
          await compareElements(
            testInfo,
            { page: review },
            { page: compared },
            `${part} in the review, ${theme}`,
            reviewPart,
            comparedPart,
          ),
        );
      }
    }
    expectNoDifferences(comparisons);
  });
}

for (const theme of themes) {
  test(`PR-03.1 and CV-19.4 the editor's review matches the design preview's in the ${theme} theme`, async ({
    page: real,
    context,
  }, testInfo) => {
    test.setTimeout(120_000);
    const preview = await context.newPage();
    for (const page of [real, preview]) {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    }
    await withoutFileSystemAccess(real);
    await openFixtureFile(real, "online-shop");
    await handOverChanges(real, {
      title: "Add wishlists",
      operations: previewChanges,
      undoLabel: "Add wishlists",
    });
    await preview.goto(`${basePath}/d/online-shop?show=changes`);

    const comparisons: Comparison[] = [];
    const screen = "[data-change-review]";
    const compareScreens = async (label: string) => {
      for (const page of [preview, real]) {
        await page.bringToFront();
        await expectReview(page, "Add wishlists");
        await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
        await settle(page, screen);
      }
      comparisons.push(
        await compareElements(testInfo, { page: preview }, { page: real }, label, screen, screen),
      );
    };
    await compareScreens(`the review ${theme}`);
    for (const page of [preview, real]) {
      await page.bringToFront();
      await showLayoutChanges(page).check();
      await reviewRow(page, "email_address").first().getByRole("button").click();
    }
    await compareScreens(`the review at a change ${theme}`);
    expectNoDifferences(comparisons);
  });
}
