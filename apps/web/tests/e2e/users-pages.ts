// Steps of /settings/users (SV-10), shared by the design preview and the server build.
import { expect, type Locator, type Page } from "@playwright/test";

import { pressTab } from "./browser-abilities";

export const userRows = (page: Page): Locator =>
  page.getByRole("list", { name: "Accounts" }).getByRole("listitem");
export const userRow = (page: Page, name: string): Locator =>
  userRows(page).filter({ hasText: name });
export const userCount = (page: Page): Locator => page.getByTestId("user-count");
export const userSearch = (page: Page): Locator => page.getByRole("searchbox", { name: "Search" });
export const userMenuButton = (page: Page, name: string): Locator =>
  page.getByRole("button", { name: `Actions for ${name}`, exact: true });

/** Opens the account's menu and picks the change with the keyboard alone, then says yes. */
export async function changeUserByKeyboard(
  page: Page,
  name: string,
  action: string,
): Promise<void> {
  await askByKeyboard(page, name, action);
  await page.getByRole("dialog").getByRole("button", { name: action, exact: true }).press("Enter");
}

/** Opens the question before the change with the keyboard alone. */
export async function askByKeyboard(page: Page, name: string, action: string): Promise<void> {
  await userMenuButton(page, name).press("Enter");
  const menuItem = page.getByRole("menuitem", { name: action, exact: true });
  await expect(menuItem).toBeVisible();
  await expect(page.getByRole("menuitem").first()).toBeFocused();
  const actions = await page.getByRole("menuitem").allInnerTexts();
  const position = actions.findIndex((text) => text.trim() === action);
  for (let step = 0; step < position; step += 1) {
    await page.keyboard.press("ArrowDown");
  }
  await expect(menuItem).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  // Fades out for a moment, in which another account's menu would be a second one.
  await expect(page.getByRole("menu")).toHaveCount(0);
}

/** The dialog of deleting an account, opened from its menu with the keyboard alone (SV-10.5). */
export async function openDeleteUserDialog(page: Page, name: string): Promise<Locator> {
  await askByKeyboard(page, name, "Delete account");
  const dialog = page.getByRole("dialog", { name: `Delete the account of ${name}?` });
  await expect(dialog.getByTestId("delete-user-warning")).toContainText("cannot be undone");
  return dialog;
}

export const pendingInvitations = (page: Page): Locator =>
  page.getByRole("list", { name: "Pending invitations" }).getByRole("listitem");

/**
 * Goes from the account to the end of the list of 500 with the End key, and checks that few rows are in
 * the page and that Tab then goes on from that account.
 */
export async function reachEndOf500ByKeyboard(
  page: Page,
  people: { first: string; second: string; last: string },
): Promise<void> {
  await userMenuButton(page, people.first).focus();
  await expect(async () => {
    await page.keyboard.press("End");
    expect(await userRows(page).count()).toBeLessThan(60);
    await expect(userCount(page)).toHaveText("500 accounts, no more.", { timeout: 250 });
  }).toPass({ timeout: 30_000 });
  // Pressed again when the last accounts were not laid out yet.
  await expect(async () => {
    await page.keyboard.press("End");
    await expect(userRow(page, people.last)).toBeInViewport({ timeout: 500 });
  }).toPass({ timeout: 30_000 });
  await expect(userRow(page, people.last)).toHaveAttribute("aria-posinset", "500");
  expect(await userRows(page).count()).toBeLessThan(60);

  await expect(userMenuButton(page, people.first)).toBeFocused();
  await pressTab(page);
  await expect(userMenuButton(page, people.second)).toBeFocused();
  await expect(userMenuButton(page, people.second)).toBeInViewport();
}
