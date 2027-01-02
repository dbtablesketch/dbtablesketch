// The accounts of an instance in the design preview (SV-10). The server build runs the same page against
// the real server in tests/server/users-page.spec.ts.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";
import { expectNoSidewaysScrolling } from "./team-groups-pages";
import {
  changeUserByKeyboard,
  reachEndOf500ByKeyboard,
  userCount,
  userMenuButton,
  userRow,
  userRows,
  userSearch,
} from "./users-pages";

const previewAddress = `${basePath}/design-preview/users`;

/** Each state's address and a text only it has. */
const states = [
  { state: "few", text: "4 accounts, no more." },
  { state: "many", text: "50 accounts loaded, more follow." },
  { state: "failed", text: "Could not load the accounts." },
  { state: "suspend", text: "Suspend Bea Member?" },
  { state: "unsuspend", text: "Unsuspend Gustav Guest?" },
  { state: "make-admin", text: "Make Bea Member an admin?" },
  { state: "remove-admin", text: "Remove Cleo Example as admin?" },
  { state: "suspend-self", text: "Suspend your own account?" },
  { state: "remove-self", text: "Remove yourself as admin?" },
  { state: "remove-photo", text: "Remove the photo of Bea Member?" },
  { state: "refused", text: "There is no such account." },
  { state: "invite", text: "You get a link to give to them." },
  { state: "invitation-link", text: "Give this link to fred@example.com." },
  { state: "delete", text: "It has no personal diagrams." },
  { state: "delete-owners", text: "2 teams with their diagrams go too" },
  { state: "delete-refused", text: "A team with other members would have no owner." },
  { state: "delete-gone", text: "There is no such account." },
];

for (const { state, text } of states) {
  test(`SV-10.6 the preview's accounts ${state} fit a phone, and axe finds nothing on them`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 700 });
    await page.goto(`${previewAddress}/${state}`);
    await expect(page.getByText(text)).toBeVisible();
    await expectNoSidewaysScrolling(page);
    await expectNoAxeViolationsInBothThemes(page, `the accounts ${state}`);
  });
}

test("SV-10.6 the preview's 500 accounts are reached by keyboard with fewer than 60 in the page", async ({
  page,
}) => {
  await page.goto(`${previewAddress}/many`);
  await reachEndOf500ByKeyboard(page, {
    first: "Bea Member",
    second: "Cleo Example",
    last: "Person 495",
  });
});

test("SV-10.4 the last admin's menu says why it does nothing, until there is another admin", async ({
  page,
}) => {
  await page.goto(`${previewAddress}/few`);
  await userMenuButton(page, "Ada Admin").press("Enter");
  for (const action of ["Suspend", "Remove as admin"]) {
    const menuItem = page.getByRole("menuitem", { name: action });
    await expect(menuItem).toBeFocused();
    await expect(menuItem).toHaveAttribute("aria-disabled", "true");
    await expect(menuItem).toContainText("You are the last admin. Make somebody else an admin");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.keyboard.press("ArrowDown");
  }
  await expectNoAxeViolationsInBothThemes(page, "the last admin's menu", true);
  await page.keyboard.press("Escape");
  await expect(userMenuButton(page, "Ada Admin")).toBeFocused();

  await changeUserByKeyboard(page, "Bea Member", "Make admin");
  await expect(userRow(page, "Bea Member")).toContainText("Admin");
  await expect(page.getByTestId("user-notice")).toHaveText("Bea Member is an admin now.");
  await expect(userMenuButton(page, "Bea Member")).toBeFocused();
  await userMenuButton(page, "Ada Admin").press("Enter");
  await expect(page.getByRole("menuitem", { name: "Suspend", exact: true })).toHaveAttribute(
    "aria-disabled",
    "false",
  );
});

test("AC-07.7 the preview's Remove photo asks first, then the initials show", async ({ page }) => {
  await page.goto(`${previewAddress}/few`);
  const row = userRow(page, "Bea Member");
  await expect(row.locator("img")).toBeVisible();
  await changeUserByKeyboard(page, "Bea Member", "Remove photo");
  await expect(row.locator("img")).toHaveCount(0);
  await expect(row).toContainText("BM");
  await expect(page.getByTestId("user-notice")).toHaveText("The photo of Bea Member is removed.");
  await expect(userMenuButton(page, "Bea Member")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Suspend", exact: true })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Remove photo" })).toHaveCount(0);
});

test("SV-10.1 the preview's search finds by name and email, and says when it finds nobody", async ({
  page,
}) => {
  await page.goto(`${previewAddress}/many`);
  await userSearch(page).focus();
  await page.keyboard.type("GUSTAV");
  await expect(userRows(page)).toHaveCount(1);
  await expect(userRow(page, "Gustav Guest")).toContainText("Suspended");
  await userSearch(page).fill("nobody at all");
  await expect(userCount(page)).toHaveText("No account has this in its name or email.");
  await expect(userRows(page)).toHaveCount(0);
  await userSearch(page).fill("");
  await expect(userCount(page)).toHaveText("50 accounts loaded, more follow.");
});

test("SV-10.1 a next page that fails says so, and Try again brings it", async ({ page }) => {
  await page.goto(`${previewAddress}/more-failed`);
  await userMenuButton(page, "Bea Member").focus();
  await expect(async () => {
    await page.keyboard.press("End");
    await expect(page.getByText("Could not load more accounts.")).toBeVisible({ timeout: 250 });
  }).toPass();
  await page.getByRole("button", { name: "Try again" }).press("Enter");
  // 50 before; from there the list may go on to its end by itself.
  await expect(userCount(page)).toHaveText(/^\d{3} accounts/);
  await expect(page.getByText("Could not load more accounts.")).toHaveCount(0);
});
