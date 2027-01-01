// The design preview with Help > Install app (PG-18.6), `?show=install-app`. What the entry does in the
// app is in tests/offline/install-app.spec.ts.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import {
  expectHelpEntriesInOrder,
  installEntry,
  openHelpMenu,
  searchInPalette,
} from "./install-app-steps";

test("PG-18.6 the preview has Install app between Take the tour and About, and in the palette", async ({
  page,
}) => {
  await page.goto(`${basePath}/d/online-shop?show=install-app`);
  await openHelpMenu(page);
  await expect(installEntry(page)).toBeVisible();
  await expectHelpEntriesInOrder(page);
  await installEntry(page).click();
  await expect(page.getByText("Not built yet: this is a design preview")).toBeVisible();

  await searchInPalette(page, "Install app");
  await expect(page.getByRole("option", { name: "Install app", exact: true })).toBeVisible();
});

test("PG-18.6 without it the preview has no such entry", async ({ page }) => {
  await page.goto(`${basePath}/d/online-shop`);
  await openHelpMenu(page);
  await expect(page.getByRole("menuitem", { name: "About DBTableSketch" })).toBeVisible();
  await expect(installEntry(page)).toHaveCount(0);
});
