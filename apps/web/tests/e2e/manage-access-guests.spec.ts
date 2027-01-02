// Guests in the design preview: Manage access (TM-06.1, TM-06.5) and Shared with me (TM-06.4). The
// server build runs the same steps in tests/server/guests.spec.ts.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { openMenuWithEnter } from "./browser-abilities";
import {
  checkGuestsWithAxe,
  checkRefusedEmail,
  guestInvitation,
  guestsHeading,
  inviteGuest,
  revokeButton,
} from "./manage-access-guests-pages";
import { openManageAccess, shareButton } from "./manage-access-pages";
import {
  accessEntry,
  accessManagers,
  expectPeopleFitAPhone,
  levelChoice,
  removeAccessButton,
} from "./manage-access-people-pages";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";

async function openPreviewDialog(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto(`${basePath}/d/online-shop?show=sharing-team`);
  await expect(shareButton(page)).toBeVisible();
  await openManageAccess(page);
  await expect(accessManagers(page)).toBeVisible();
}

test("TM-06.1 TM-06.5 the preview invites a guest, revokes the invitation and removes a guest", async ({
  page,
}) => {
  await openPreviewDialog(page);
  await expect(guestInvitation(page, "dan@example.com")).toContainText(
    "Invited: can view, by Ada Admin, until",
  );
  await checkRefusedEmail(page);
  const link = await inviteGuest(page, "ines@example.com", "Can comment");
  expect(link).toContain("/design-preview/invitation/diagram-signed-out");
  await expect(guestInvitation(page, "ines@example.com")).toContainText("Invited: can comment");

  await revokeButton(page, "ines@example.com").click();
  await expect(guestInvitation(page, "ines@example.com")).toHaveCount(0);
  await expect(guestsHeading(page)).toBeFocused();

  await levelChoice(page, "Gus Guest", "comment").click();
  await expect(page.getByRole("menuitemradio")).toHaveText(["Can view", "Can comment"]);
  await page.keyboard.press("Escape");
  await removeAccessButton(page, "Gus Guest").click();
  await expect(accessEntry(page, "Gus Guest")).toHaveCount(0);
  await expect(guestsHeading(page)).toBeFocused();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`TM-06.1 axe finds nothing on the preview's guests, which fit a phone, ${colorScheme}`, async ({
    page,
  }) => {
    await openPreviewDialog(page);
    await checkGuestsWithAxe(page, colorScheme);
    await expectPeopleFitAPhone(page);
  });
}

test("TM-06.4 the preview's Shared with me has Leave, which asks first", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await page.goto(`${basePath}/design-preview/places/shared`);
  const cards = page.locator("[data-dashboard-diagram]");
  await expect(cards.locator("[data-diagram-level]")).toHaveText(["View only", "Can comment"]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await expectNoAxeViolationsInBothThemes(page, "Shared with me");

  const menuButton = cards.first().getByRole("button", { name: "Diagram actions" });
  const question = page.getByRole("dialog", { name: "Leave Billing?" });
  await openMenuWithEnter(menuButton);
  await page.getByRole("menuitem", { name: "Leave" }).click();
  await expectNoAxeViolationsInBothThemes(page, "the question before leaving");
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(question).toHaveCount(0);
  await expect(menuButton).toBeFocused();

  await openMenuWithEnter(menuButton);
  await page.getByRole("menuitem", { name: "Leave" }).click();
  await question.getByRole("button", { name: "Leave" }).click();
  await expect(cards.locator("[data-diagram-name]")).toHaveText(["Online shop"], {
    useInnerText: true,
  });
  await expect(page.locator("[data-place-switcher]")).toBeFocused();
});
