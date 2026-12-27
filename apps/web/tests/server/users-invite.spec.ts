// Inviting a person to the instance (SV-10.2) on the server build against the real binary. The page is
// the admin's; the invited person has a browser of their own.
import type { Browser, Page } from "@playwright/test";

import { answeredStorageState } from "../e2e/first-visit-answered";
import { expectNoAxeViolationsInBothThemes } from "../e2e/shared-view-pages";
import { pendingInvitations, userRow } from "../e2e/users-pages";
import {
  admin,
  member,
  placesKeeping,
  setUpThroughApi,
  signedInUser,
  signInPage,
} from "./account-steps";
import { expect, test } from "./server-fixture";
import { invitationDetail, recordAddresses } from "./team-invitation-steps";

async function openInvitedBrowser(browser: Browser, origin: string): Promise<Page> {
  const context = await browser.newContext({
    baseURL: origin,
    storageState: answeredStorageState(origin),
  });
  return context.newPage();
}

/** Invites the email on the page with the keyboard and answers the link, which shows once. */
async function inviteInPage(page: Page, email: string): Promise<string> {
  await page.getByRole("button", { name: "Invite a person" }).press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Email")).toBeFocused();
  await page.keyboard.type(email);
  await page.keyboard.press("Enter");
  const link = await dialog.getByLabel("Link", { exact: true }).inputValue();
  await dialog.getByRole("button", { name: "Done" }).press("Enter");
  await expect(dialog).toHaveCount(0);
  return link;
}

test("SV-10.2 an invited person makes an account while sign-up and accounts by invitation are off", async ({
  page,
  request,
  browser,
  server,
}) => {
  await setUpThroughApi(request);
  const closed = await request.put("/api/instance/settings", {
    data: { sign_up_open: false, invitations_create_accounts: false },
  });
  expect(closed.status()).toBe(200);
  await signInPage(page, admin);
  await page.goto("/settings/users");
  const link = await inviteInPage(page, member.email);
  const token = new URL(link).hash.slice(1);
  expect(token).not.toBe("");
  await expect(pendingInvitations(page)).toHaveCount(1);
  await expect(pendingInvitations(page)).toContainText(member.email);
  await expect(pendingInvitations(page)).toContainText(`Invited by ${admin.name}`);
  await page.getByRole("button", { name: "Invite a person" }).press("Enter");
  // Opened again, the dialog has the empty form and no link.
  await expect(page.getByRole("dialog").getByLabel("Email")).toHaveValue("");
  await expect(page.getByRole("dialog").getByLabel("Link", { exact: true })).toHaveCount(0);
  await page.keyboard.press("Escape");

  const invitedPage = await openInvitedBrowser(browser, server.origin);
  const addresses = recordAddresses(invitedPage);
  await invitedPage.goto(link);
  await expect(
    invitedPage.getByRole("heading", { name: `${admin.name} invited you to DBTableSketch` }),
  ).toBeVisible();
  await expect(invitationDetail(invitedPage, "Invited email")).toHaveText(member.email);
  await expect(invitedPage.getByRole("link", { name: "Sign in", exact: true })).toHaveCount(0);
  await expectNoAxeViolationsInBothThemes(invitedPage, "the invitation to the instance");
  await invitedPage.getByRole("button", { name: "Create account" }).press("Enter");
  await invitedPage.getByLabel("Name").fill(member.name);
  await invitedPage.getByLabel("Password").fill(member.password);
  await invitedPage.keyboard.press("Enter");

  await expect(invitedPage).toHaveURL(`${server.origin}/`);
  expect(await signedInUser(invitedPage)).toMatchObject({ email: member.email, role: "member" });
  expect(await placesKeeping(invitedPage, token)).toEqual([]);
  expect(addresses.filter((address) => address.includes(token))).toEqual([]);

  await page.reload();
  await expect(userRow(page, member.name)).toBeVisible();
  await expect(page.getByText("Nobody has an invitation that is still open.")).toBeVisible();
  // Used up.
  const secondPage = await openInvitedBrowser(browser, server.origin);
  await secondPage.goto(link);
  await expect(secondPage.getByText("This invitation does not work.")).toBeVisible();
});

test("SV-10.2 somebody signed in reads that they have an account, and a revoked link opens nothing", async ({
  page,
  request,
  browser,
  server,
}) => {
  await setUpThroughApi(request);
  await signInPage(page, admin);
  await page.goto("/settings/users");
  const ownLink = await inviteInPage(page, admin.email);
  const memberLink = await inviteInPage(page, member.email);
  await expect(pendingInvitations(page)).toHaveCount(2);
  await page
    .getByRole("button", { name: `Revoke the invitation of ${member.email}` })
    .press("Enter");
  await expect(pendingInvitations(page)).toHaveCount(1);
  await expect(pendingInvitations(page)).toContainText(admin.email);

  const invitedPage = await openInvitedBrowser(browser, server.origin);
  await invitedPage.goto(memberLink);
  await expect(invitedPage.getByText("This invitation does not work.")).toBeVisible();

  await page.goto(ownLink);
  await expect(page.getByRole("main")).toContainText(
    `You have an account already and are signed in as ${admin.email}.`,
  );
  await expect(page.getByRole("button", { name: "Join" })).toHaveCount(0);
  await page.getByRole("button", { name: "Open the app" }).press("Enter");
  await expect(page).toHaveURL(`${server.origin}/`);
});
