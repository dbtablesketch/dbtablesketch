// Steps of the pending invitations and their mails (TM-09), shared by the design preview and the
// server build. The three places that invite have the same menu, dialogs and words.
import { expect, type Locator, type Page } from "@playwright/test";

/** One pending invitation, in the list of a team, a diagram or the instance. */
export const invitationRow = (page: Page, email: string): Locator =>
  page.getByRole("listitem").filter({ hasText: email });
export const mailStatus = (page: Page, email: string): Locator =>
  invitationRow(page, email).locator("[data-email-status]");
export const invitationMenuButton = (page: Page, email: string): Locator =>
  page.getByRole("button", { name: `Actions for the invitation of ${email}` });
export const invitationLinkDialog = (page: Page): Locator =>
  page.getByRole("dialog", { name: "Invitation link" });
export const sendAgainDialog = (page: Page): Locator =>
  page.getByRole("dialog", { name: "Send the invitation again?" });

/** Reads the link, which shows once, and closes the dialog with the keyboard. */
export async function takeLink(page: Page): Promise<string> {
  const dialog = invitationLinkDialog(page);
  const link = await dialog.getByLabel("Link", { exact: true }).inputValue();
  await dialog.getByRole("button", { name: "Done" }).press("Enter");
  await expect(dialog).toHaveCount(0);
  return link;
}

/** Opens the invitation's menu and takes the entry with the keyboard alone. */
export async function takeInvitationAction(
  page: Page,
  email: string,
  action: "Send again" | "Revoke",
): Promise<void> {
  await invitationMenuButton(page, email).press("Enter");
  const menuItem = page.getByRole("menuitem", { name: action, exact: true });
  await expect(menuItem).toBeVisible();
  await expect(page.getByRole("menuitem").first()).toBeFocused();
  if (action === "Revoke") {
    await page.keyboard.press("ArrowDown");
  }
  await expect(menuItem).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toHaveCount(0);
}

/** Sends the invitation again by keyboard and answers its new link; the menu gets the focus back. */
export async function sendAgainByKeyboard(page: Page, email: string): Promise<string> {
  await takeInvitationAction(page, email, "Send again");
  await expect(sendAgainDialog(page)).toContainText("The old link stops working.");
  await sendAgainDialog(page).getByRole("button", { name: "Send again" }).press("Enter");
  await expect(invitationLinkDialog(page)).toContainText("The old link does not work any more.");
  await expect(invitationLinkDialog(page)).toContainText(`We are sending it to ${email}.`);
  const link = await takeLink(page);
  await expect(invitationMenuButton(page, email)).toBeFocused();
  return link;
}

export async function expectNoSidewaysScroll(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()?.width ?? 0,
  );
}
