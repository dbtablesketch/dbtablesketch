// Move to folder and Move to in the design preview (DM-02.3, DM-06.4, DM-06.5, DS-06.7). The server build runs the
// same components against the real server in tests/server/move-diagram.spec.ts.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { openMenuWithEnter } from "./browser-abilities";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";

const previewAddress = `${basePath}/design-preview/places`;
const card = (page: Page, position: number) =>
  page.locator(`[data-dashboard-diagram="sample-${position}"]`);

async function openCardMenu(page: Page, position: number): Promise<void> {
  await openMenuWithEnter(card(page, position).getByRole("button", { name: "Diagram actions" }));
  await expect(page.getByRole("menu")).toBeVisible();
}

test("DM-06.5 DS-06.7 the dialog says who loses access and what goes along in each place, and fits a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await page.goto(`${previewAddress}/folders`);
  await openCardMenu(page, 1);
  await page.getByRole("menuitem", { name: "Move to", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: 'Move "Online shop"' });
  const outlook = dialog.locator("[data-move-outlook]");
  await expect(outlook).toContainText("Nobody loses access.");
  await dialog.getByLabel("Move to").selectOption("Online shop");
  await expect(outlook).toContainText("4 people lose access.");
  await expect(outlook).toContainText("anyone with its link can still open it");
  await expect(outlook).toContainText(
    "Its 4 discussions go with it, and the people there can read them.",
  );
  // Its color fades in once it can be used, and half of it has too little contrast.
  await expect(dialog.getByRole("button", { name: "Move", exact: true })).toHaveCSS("opacity", "1");
  await expectNoAxeViolationsInBothThemes(page, "the dialog of a move");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);

  await dialog.getByLabel("Move to").selectOption("Support tools");
  await dialog.getByRole("button", { name: "Move", exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveText("There is no team with this id.");
  await expect(card(page, 1)).toHaveCount(1);
  await dialog.getByLabel("Move to").selectOption("Data platform");
  await dialog.getByRole("button", { name: "Move", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(card(page, 1)).toHaveCount(0);
  await expect(page.getByText('Moved "Online shop" to Data platform')).toBeVisible();
});

test("DS-06.7 one discussion is said in the singular, and none not at all", async ({ page }) => {
  await page.goto(`${previewAddress}/folders`);
  for (const { position, diagramName, sentence } of [
    {
      position: 2,
      diagramName: "Old shop",
      sentence: "Its discussion goes with it, and the people there can read it.",
    },
    { position: 3, diagramName: "Invoices", sentence: null },
  ]) {
    await openCardMenu(page, position);
    await page.getByRole("menuitem", { name: "Move to", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: `Move "${diagramName}"` });
    const outlook = dialog.locator("[data-move-outlook]");
    await expect(outlook).toContainText("Nobody loses access.");
    if (sentence === null) {
      await expect(outlook).not.toContainText("discussion");
    } else {
      await expect(outlook).toContainText(sentence);
    }
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toHaveCount(0);
  }
});

test("DM-02.3 many folders scroll inside Move to folder, by keyboard on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await page.goto(`${previewAddress}/many-folders`);
  await openCardMenu(page, 4);
  await page.getByRole("menuitem", { name: "Move to folder" }).press("ArrowRight");
  const choices = page.getByRole("menuitemradio");
  await expect(choices).toHaveCount(21);
  await expect(choices.last()).toHaveAttribute("aria-checked", "true");
  const folderMenu = page.getByRole("menu", { name: "Move to folder" });
  // It is as long as its folders until it has its place.
  await expect
    .poll(async () => {
      const box = await folderMenu.boundingBox();
      return (box?.y ?? 0) + (box?.height ?? Infinity);
    })
    .toBeLessThanOrEqual(700);
  const submenu = await folderMenu.boundingBox();
  expect(submenu?.x).toBeGreaterThanOrEqual(0);
  // Below the top of the window: opening the list has not scrolled the page away from the card.
  expect(submenu?.y).toBeGreaterThanOrEqual(0);
  expect((submenu?.x ?? 0) + (submenu?.width ?? 0)).toBeLessThanOrEqual(360);
  expect((submenu?.y ?? 0) + (submenu?.height ?? 0)).toBeLessThanOrEqual(700);
  await expectNoAxeViolationsInBothThemes(page, "Move to folder", true);
  await choices.first().press("Enter");
  await expect(page.locator("[data-folder-count]").first()).toHaveText("3 diagrams");
});

test("DM-02.3 DM-06.4 neither shows without folders or to who may only view", async ({ page }) => {
  await page.goto(`${previewAddress}/no-folders`);
  await openCardMenu(page, 1);
  await expect(page.getByRole("menuitem", { name: "Move to folder" })).toHaveCount(0);
  await expect(page.getByRole("menuitem", { name: "Move to", exact: true })).toHaveCount(1);
  await page.goto(`${previewAddress}/member-folders`);
  await openCardMenu(page, 1);
  await expect(page.getByRole("menuitem", { name: /^Move to/ })).toHaveCount(0);
});
