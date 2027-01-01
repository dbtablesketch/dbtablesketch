// The guided tour's offer on the start page (NV-10.1) in the static build: a card for a browser without a
// diagram, until it is answered or a diagram was seen. On a server: tests/server/guided-tour-card.spec.ts.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import {
  expectTourCardInItsPlace,
  expectTourPage,
  tourCard,
  watchForTourCard,
} from "./guided-tour-pages";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";
import { chooseTemplate } from "./start-page-pages";

const emptyListText = (page: Page) => page.getByText("No diagrams in this browser yet");

async function openEmptyStartPage(page: Page): Promise<void> {
  await page.goto(`${basePath}/`);
  await expect(emptyListText(page)).toBeVisible();
}

for (const width of [360, 1440]) {
  test(`NV-10.1 a browser with no diagram gets the card, which covers and opens nothing, at ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await openEmptyStartPage(page);
    await expectTourCardInItsPlace(page, emptyListText(page));
    await expect(page).toHaveURL(`${basePath}/`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    await expectNoAxeViolationsInBothThemes(page, "the start page with the tour's card");
  });
}

test("NV-10.1 No thanks takes the card away for good", async ({ page }) => {
  await openEmptyStartPage(page);
  await tourCard(page).getByRole("button", { name: "No thanks" }).click();
  await expect(tourCard(page)).toHaveCount(0);
  await expect(page).toHaveURL(`${basePath}/`);
  const hasShownCard = await watchForTourCard(page);
  await openEmptyStartPage(page);
  expect(await hasShownCard()).toBe(false);
});

test("NV-10.1 Start the tour opens it, and the card does not come back", async ({ page }) => {
  await openEmptyStartPage(page);
  await tourCard(page).getByRole("button", { name: "Start the tour" }).click();
  await expect(page).toHaveURL(`${basePath}/tour`);
  await expectTourPage(page);
  await page.goBack();
  await expect(emptyListText(page)).toBeVisible();
  await expect(tourCard(page)).toHaveCount(0);
});

test("NV-10.1 a browser that has a diagram never gets the card, nor once the last one is deleted", async ({
  page,
}) => {
  await openEmptyStartPage(page);
  await expect(tourCard(page)).toBeVisible();
  await chooseTemplate(page, "Blog");

  const hasShownCard = await watchForTourCard(page);
  await page.goto(`${basePath}/`);
  const actions = page.getByRole("button", { name: "Actions for Blog" });
  await expect(actions).toBeVisible();
  expect(await hasShownCard()).toBe(false);

  await actions.click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  const confirmation = page.getByRole("dialog", { name: 'Delete "Blog"?' });
  await confirmation.getByRole("button", { name: "Delete" }).click();
  await expect(emptyListText(page)).toBeVisible();
  expect(await hasShownCard()).toBe(false);
  await openEmptyStartPage(page);
  expect(await hasShownCard()).toBe(false);
});
