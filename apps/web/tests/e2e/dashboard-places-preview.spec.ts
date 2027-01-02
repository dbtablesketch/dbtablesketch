// The dashboard's places in the design preview (DM-06.1, DM-06.3). The server build runs the same
// components against the real server in tests/server/dashboard-places.spec.ts.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";

const previewAddress = `${basePath}/design-preview/places`;

test("DM-06.1 the preview's places are chosen by keyboard, and the open menu fits a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await page.goto(previewAddress);
  const switcher = page.locator("[data-place-switcher]");
  await expect(switcher).toHaveText(/Personal/);
  await expectNoAxeViolationsInBothThemes(page, "the dashboard's places");

  await switcher.press("Enter");
  await expect(page.getByRole("menuitemradio")).toHaveText([
    "Personal",
    "Data platform",
    "Online shop",
    "Support tools",
    "Shared with me",
  ]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  const team = page.getByRole("menuitemradio", { name: "Data platform" });
  await expect(async () => {
    await page.keyboard.press("ArrowDown");
    await expect(team).toBeFocused({ timeout: 250 });
  }).toPass();
  await page.keyboard.press("Enter");
  await expect(switcher).toHaveText(/Data platform/);
});

test("DM-06.3 the preview's New diagram and Make a copy ask where to save, with the place shown first", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await page.goto(`${previewAddress}/team`);
  for (const name of ["New diagram", "Make a copy"]) {
    await page.getByRole("button", { name }).click();
    const dialog = page.getByRole("dialog", { name });
    await expect(dialog.getByLabel("Save in").locator("option:checked")).toHaveText(
      "Data platform",
    );
    await expectNoAxeViolationsInBothThemes(page, `the dialog ${name}`);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  }
});

test("DM-06.1 DM-06.3 without a team the preview has Personal and New team, and no question", async ({
  page,
}) => {
  await page.goto(`${previewAddress}/no-teams`);
  await page.getByRole("button", { name: "New diagram" }).click();
  const newDiagram = page.getByRole("dialog", { name: "New diagram" });
  await expect(newDiagram.getByRole("button", { name: "Create" })).toBeVisible();
  await expect(newDiagram.getByLabel("Save in")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(newDiagram).toHaveCount(0);
  await page.locator("[data-place-switcher]").click();
  await expect(page.getByRole("menuitemradio")).toHaveText(["Personal"]);
  await page.getByRole("menuitem", { name: "New team" }).click();
  const newTeam = page.getByRole("dialog", { name: "New team" });
  await newTeam.getByLabel("Team name").fill("Warehouse");
  await newTeam.getByRole("button", { name: "Create team" }).click();
  await expect(page.locator("[data-place-switcher]")).toHaveText(/Warehouse/);
});
