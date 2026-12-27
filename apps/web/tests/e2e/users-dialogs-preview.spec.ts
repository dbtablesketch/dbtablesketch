// Inviting people and deleting their accounts in the design preview (SV-10.2, SV-10.5). The server build
// runs the same dialogs against the real server in tests/server/users-invite.spec.ts and
// tests/server/users-delete.spec.ts.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import {
  openDeleteUserDialog,
  pendingInvitations,
  userMenuButton,
  userRow,
  userSearch,
} from "./users-pages";

const previewAddress = `${basePath}/design-preview/users`;

test("SV-10.5 the preview's Delete waits for each new owner and the email, by keyboard", async ({
  page,
}) => {
  await page.goto(`${previewAddress}/delete-owners`);
  const dialog = page.getByRole("dialog");
  const deleteButton = dialog.getByRole("button", { name: "Delete account" });
  await expect(dialog).toContainText("This deletes the account and its 12 personal diagrams.");
  await dialog.getByLabel("Type their email to confirm").fill("BEA@example.com");
  await expect(deleteButton).toBeDisabled();
  await dialog.getByLabel("New owner of Warehouse").selectOption("Ada Admin (you)");
  await expect(deleteButton).toBeDisabled();
  await dialog.getByLabel(/^New owner of Reports/).selectOption("Cleo Example");
  await expect(deleteButton).toBeEnabled();
  await deleteButton.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(userRow(page, "Bea Member")).toHaveCount(0);
  await expect(userSearch(page)).toBeFocused();
  await expect(page.getByTestId("deletion-notice")).toHaveText(
    "The account of Bea Member was deleted.",
  );
});

test("SV-10.5 a refusal shows the teams as they are now and keeps the typed email", async ({
  page,
}) => {
  await page.goto(`${previewAddress}/delete-refused`);
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("alert")).toContainText("would have no owner");
  await expect(dialog.getByLabel("New owner of Warehouse")).toHaveValue("");
  await expect(dialog.getByLabel("Type their email to confirm")).toHaveValue("bea@example.com");
  await expect(dialog.getByRole("button", { name: "Delete account" })).toBeDisabled();
});

test("SV-10.5 one's own menu has no Delete account, and Cancel leads back to the menu", async ({
  page,
}) => {
  await page.goto(`${previewAddress}/suspend-self`);
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).press("Enter");
  await userMenuButton(page, "Ada Admin").press("Enter");
  await expect(page.getByRole("menuitem")).toHaveCount(2);
  await page.keyboard.press("Escape");
  const dialog = await openDeleteUserDialog(page, "Bea Member");
  await dialog.getByRole("button", { name: "Cancel" }).press("Enter");
  await expect(userMenuButton(page, "Bea Member")).toBeFocused();
});

test("SV-10.2 the preview's link shows until Done, and Revoke takes the invitation away", async ({
  page,
}) => {
  await page.goto(`${previewAddress}/few`);
  const inviteButton = page.getByRole("button", { name: "Invite a person" });
  await inviteButton.press("Enter");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Email").fill("fred");
  await page.keyboard.press("Enter");
  await expect(dialog.getByLabel("Email")).toBeFocused();
  await expect(dialog).toContainText("Enter an email address.");
  await dialog.getByLabel("Email").fill("fred@example.com");
  await page.keyboard.press("Enter");
  await expect(dialog.getByLabel("Link", { exact: true })).toHaveValue(/#a-sample-link$/);
  await expect(dialog.getByRole("button", { name: "Copy link" })).toBeFocused();
  await page.keyboard.press("Escape");
  await dialog.getByRole("button", { name: "Done" }).press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(inviteButton).toBeFocused();

  await expect(pendingInvitations(page)).toHaveCount(1);
  await page
    .getByRole("button", { name: "Revoke the invitation of fred@example.com" })
    .press("Enter");
  await expect(pendingInvitations(page)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Pending invitations" })).toBeFocused();
});
