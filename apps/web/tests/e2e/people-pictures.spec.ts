// Pictures of the screens for people, groups and guests, to look at: CI keeps them for a day (ci.yml,
// e2e), and they are compared with nothing.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { guestsHeading } from "./manage-access-guests-pages";
import { accessDialog, openManageAccess, shareButton } from "./manage-access-pages";
import { groupRow } from "./team-groups-pages";

const screens = [
  { name: "laptop", viewport: { width: 1440, height: 900 } },
  { name: "phone", viewport: { width: 390, height: 844 } },
] as const;

async function takePictures(page: Page, name: string): Promise<void> {
  for (const screen of screens) {
    await page.setViewportSize(screen.viewport);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.screenshot({
        path: `test-results/pictures/${name}-${screen.name}-${colorScheme}.png`,
        fullPage: true,
        animations: "disabled",
      });
    }
  }
}

test("Manage access with guests is there to look at", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto(`${basePath}/d/online-shop?show=sharing-team`);
  await expect(shareButton(page)).toBeVisible();
  await openManageAccess(page);
  await expect(guestsHeading(page)).toBeVisible();
  await takePictures(page, "manage-access-people");
  // The dialog scrolls inside, so the guests get pictures of their own.
  await guestsHeading(page).scrollIntoViewIfNeeded();
  await accessDialog(page).getByRole("button", { name: "Invite a guest" }).scrollIntoViewIfNeeded();
  await takePictures(page, "manage-access-guests");
});

test("the invitation to a diagram is there to look at", async ({ page }) => {
  for (const state of ["signed-out", "signed-in"]) {
    await page.goto(`${basePath}/design-preview/invitation/diagram-${state}`);
    await expect(page.getByRole("heading", { name: "Open Online shop" })).toBeVisible();
    await takePictures(page, `invitation-diagram-${state}`);
  }
});

test("the groups of a team are there to look at", async ({ page }) => {
  for (const state of ["groups", "groups-member"]) {
    await page.goto(`${basePath}/design-preview/teams/${state}`);
    await expect(groupRow(page, "Backend")).toBeVisible();
    await takePictures(page, `team-${state}`);
  }
  await page.goto(`${basePath}/design-preview/teams/groups`);
  await page.getByRole("button", { name: "Change the members of Backend" }).click();
  await expect(page.getByRole("dialog", { name: "Members of Backend" })).toBeVisible();
  await takePictures(page, "team-group-members");
});
