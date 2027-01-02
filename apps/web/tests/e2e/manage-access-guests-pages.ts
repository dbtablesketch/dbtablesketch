// Steps of the guests in Manage access (TM-06.1, TM-06.5), shared by the design preview and the server
// build.
import { expect, type Page } from "@playwright/test";

import { accessDialog, expectNoAxeViolations } from "./manage-access-pages";

export const guestsHeading = (page: Page) =>
  accessDialog(page).getByRole("heading", { name: "Guests", exact: true });
export const inviteGuestButton = (page: Page) =>
  accessDialog(page).getByRole("button", { name: "Invite a guest" });
export const inviteDialog = (page: Page) => page.getByRole("dialog", { name: "Invite a guest" });
export const linkDialog = (page: Page) => page.getByRole("dialog", { name: "Invitation link" });
export const guestInvitation = (page: Page, email: string) =>
  accessDialog(page).locator(`[data-guest-invitation="${email}"]`);
export const revokeButton = (page: Page, email: string) =>
  accessDialog(page).getByRole("button", { name: `Revoke the invitation of ${email}` });

/** Fills the form in and answers the link, which Done then closes for good. */
export async function inviteGuest(
  page: Page,
  email: string,
  level: "Can view" | "Can comment",
): Promise<string> {
  await inviteGuestButton(page).click();
  await inviteDialog(page).getByLabel("Email").fill(email);
  await inviteDialog(page).getByText(level, { exact: true }).click();
  await inviteDialog(page).getByRole("button", { name: "Create link" }).click();
  await expect(linkDialog(page)).toContainText(`Give this link to ${email}.`);
  await expect(linkDialog(page).getByRole("button", { name: "Copy link" })).toBeFocused();
  // Only Done closes it, since the link is not shown again.
  await page.keyboard.press("Escape");
  const link = await linkDialog(page).getByLabel("Link").inputValue();
  await linkDialog(page).getByRole("button", { name: "Done" }).click();
  await expect(linkDialog(page)).toHaveCount(0);
  await expect(inviteGuestButton(page)).toBeFocused();
  await expect(guestInvitation(page, email)).toBeVisible();
  return link;
}

/** TM-06.1: a refused email is said at the field, and what was typed stays. */
export async function checkRefusedEmail(page: Page): Promise<void> {
  await inviteGuestButton(page).click();
  const dialog = inviteDialog(page);
  await expect(dialog.getByRole("radio")).toHaveCount(2);
  await expect(dialog).toContainText("To edit together, use a team.");
  await dialog.getByLabel("Email").fill("gus");
  await dialog.getByText("Can comment", { exact: true }).click();
  // In the field, since in Safari a click on a choice does not give it the focus.
  await dialog.getByLabel("Email").press("Enter");
  await expect(dialog).toContainText("Enter an email address like name@example.com.");
  await expect(dialog.getByLabel("Email")).toBeFocused();
  await expect(dialog.getByLabel("Email")).toHaveValue("gus");
  await expect(dialog.getByRole("radio", { name: "Can comment" })).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(accessDialog(page)).toBeVisible();
  await expect(inviteGuestButton(page)).toBeFocused();
}

/** axe on the list of guests and on the form, in one theme: both take too long for one test. */
export async function checkGuestsWithAxe(page: Page, colorScheme: "light" | "dark"): Promise<void> {
  await page.emulateMedia({ colorScheme });
  await expectNoAxeViolations(page, `the guests (${colorScheme})`);
  await inviteGuestButton(page).click();
  await expect(inviteDialog(page)).toBeVisible();
  await expectNoAxeViolations(page, `the form to invite (${colorScheme})`);
  await page.keyboard.press("Escape");
  await expect(inviteDialog(page)).toHaveCount(0);
}
