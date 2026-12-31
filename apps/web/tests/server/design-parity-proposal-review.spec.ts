// A proposal's review in the editor against the design preview's, pixel for pixel in both themes (PR-03.1,
// CV-19.4), on the online shop. Who sent it and when differ, so what stands above the list is left out.
// The preview's own states are pictures to look at, which CI keeps for a day (ci.yml, server-e2e).
import type { Page } from "@playwright/test";

import { previewChanges } from "../../src/lib/features/design-preview/preview-change-operations";
import { reviewRow, showLayoutChanges } from "../e2e/change-review-pages";
import {
  compareElements,
  expectNoDifferences,
  themes,
  type Comparison,
} from "../e2e/design-parity-pages";
import { shareShopWithMember } from "./access-steps";
import { setUpThroughApi } from "./account-steps";
import { openOnlineShop } from "./diagram-steps";
import {
  makeProposingToken,
  openProposal,
  openProposalsPreview,
  openProposalsTab,
  proposalListTab,
  reviewOpenedProposal,
  sendProposal,
} from "./proposal-steps";
import { expect, test } from "./server-fixture";

const title = "Add wishlists";
const screen = "[data-change-review]";

/** The pointer is away, the fonts are loaded and the canvas is drawn afresh at its place. */
async function settle(page: Page): Promise<void> {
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

for (const theme of themes) {
  test(`PR-03.1 CV-19.4 the editor's review of a proposal matches the design preview's in the ${theme} theme`, async ({
    page: real,
    context,
    request,
    server,
  }, testInfo) => {
    test.setTimeout(120_000);
    await shareShopWithMember(real, request, "edit");
    const token = await makeProposingToken(request);
    await sendProposal(server.origin, token, title, previewChanges);
    const preview = await context.newPage();
    for (const page of [real, preview]) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    }
    await openOnlineShop(real);
    await openProposalsTab(real);
    await openProposalsPreview(preview);
    for (const page of [preview, real]) {
      await page.bringToFront();
      await openProposal(page, title);
      await page.addStyleTag({
        content: '[data-testid="change-review-about"] { display: none !important; }',
      });
      await reviewOpenedProposal(page, title);
    }

    const comparisons: Comparison[] = [];
    const compareScreens = async (label: string) => {
      for (const page of [preview, real]) {
        await page.bringToFront();
        await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
        await settle(page);
      }
      comparisons.push(
        await compareElements(testInfo, { page: preview }, { page: real }, label, screen, screen),
      );
    };
    await compareScreens(`a proposal ${theme}`);
    for (const page of [preview, real]) {
      await page.bringToFront();
      await showLayoutChanges(page).check();
      await reviewRow(page, "email_address").first().getByRole("button").click();
    }
    await compareScreens(`a proposal at a change ${theme}`);
    expectNoDifferences(comparisons);
  });
}

for (const [pictureName, listName, proposalTitle] of [
  ["open", "Open", title],
  ["edited-since", "Open", "Split the name of a user into first name and last name"],
  ["does-not-fit", "Closed", "Rename suppliers to vendors"],
  ["applied", "Closed", "Keep the price at the time of the order"],
] as const) {
  test(`PR-03.1 pictures of the preview's review of a proposal, ${pictureName}`, async ({
    page,
    request,
  }) => {
    await setUpThroughApi(request);
    await page.setViewportSize({ width: 1440, height: 900 });
    await openProposalsPreview(page);
    await proposalListTab(page, listName).click();
    await openProposal(page, proposalTitle);
    await reviewOpenedProposal(page, proposalTitle);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await settle(page);
      await page.screenshot({
        path: `test-results/pictures/proposal-review-${pictureName}-${colorScheme}.png`,
      });
    }
  });
}
