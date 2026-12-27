// Invitations by mail (TM-09) on the server build, against the real binary and a mail server inside the
// test: to a team, to a diagram and to the instance, and a server without email. No message of an
// assertion prints a link.
import type { APIRequestContext, Page } from "@playwright/test";

import {
  expectNoSidewaysScroll,
  invitationLinkDialog,
  invitationMenuButton,
  invitationRow,
  mailStatus,
  sendAgainByKeyboard,
  takeInvitationAction,
  takeLink,
} from "../e2e/invitation-mails-pages";
import {
  guestInvitation,
  guestsHeading,
  inviteDialog,
  inviteGuest,
  inviteGuestButton,
} from "../e2e/manage-access-guests-pages";
import { openManageAccess } from "../e2e/manage-access-pages";
import { expectPeopleFitAPhone } from "../e2e/manage-access-people-pages";
import { expectNoAxeViolationsInBothThemes } from "../e2e/shared-view-pages";
import { setUpThroughApi } from "./account-steps";
import { openOnlineShop, storeOnlineShop } from "./diagram-steps";
import { plainTextOf, startFakeMailServer, type FakeMailServer } from "./fake-mail-server";
import { expect, test } from "./server-fixture";
import { teamName } from "./team-invitation-steps";
import { createTeam } from "./team-steps";

const invitedEmail = "dan@example.com";

/** Turns email on as the admin, whose cookie `request` holds. */
async function turnEmailOn(request: APIRequestContext, port: number): Promise<void> {
  const saved = await request.put("/api/instance/email", {
    data: {
      enabled: true,
      host: "127.0.0.1",
      port,
      security: "none",
      sender_address: "diagrams@example.com",
    },
  });
  expect(saved.status()).toBe(200);
}

/** Whether the mail with this number, from 1, goes to the invited email and holds the link. */
async function mailHoldsLink(
  mailServer: FakeMailServer,
  mailNumber: number,
  link: string,
): Promise<boolean> {
  await expect.poll(() => mailServer.mails.length).toBe(mailNumber);
  const mail = mailServer.mails[mailNumber - 1] ?? "";
  return mail.includes(`To: ${invitedEmail}`) && plainTextOf(mail).includes(link);
}

/** What the server says about a link: 200 while it works, otherwise 404. */
async function statusOfLink(request: APIRequestContext, link: string): Promise<number> {
  const token = new URL(link).hash.slice(1);
  return (await request.post("/api/invitations/read", { data: { token } })).status();
}

/** Sends the invitation again and checks that only the new link works and is in the second mail. */
async function checkSendAgain(
  page: Page,
  mailServer: FakeMailServer,
  oldLink: string,
): Promise<void> {
  const newLink = await sendAgainByKeyboard(page, invitedEmail);
  expect(newLink === oldLink).toBe(false);
  expect(await statusOfLink(page.request, oldLink)).toBe(404);
  expect(await statusOfLink(page.request, newLink)).toBe(200);
  expect(await mailHoldsLink(mailServer, 2, newLink)).toBe(true);
}

test.describe("with email on", () => {
  test.use({ hasPublicUrl: true });

  test("TM-09.1 TM-09.4 an invitation to a team is mailed, listed as Sent and sent again", async ({
    page,
  }) => {
    const mailServer = await startFakeMailServer();
    try {
      await setUpThroughApi(page.request);
      await turnEmailOn(page.request, mailServer.port);
      const teamId = await createTeam(page.request, teamName);
      await page.goto(`/settings/teams/${teamId}`);
      await page.getByRole("button", { name: "Invite", exact: true }).press("Enter");
      const dialog = page.getByRole("dialog");
      await expect(dialog).toContainText("The invitation goes out by email");
      await dialog.getByLabel("Email").fill(invitedEmail);
      await dialog.getByRole("button", { name: "Send invitation" }).press("Enter");
      await expect(invitationLinkDialog(page)).toContainText(
        `We are sending it to ${invitedEmail}.`,
      );
      await expectNoAxeViolationsInBothThemes(page, "the link of a mailed invitation");
      const link = await invitationLinkDialog(page)
        .getByLabel("Link", { exact: true })
        .inputValue();
      // Done reads the list again, which then knows that the mail was sent.
      expect(await mailHoldsLink(mailServer, 1, link)).toBe(true);
      await takeLink(page);
      await expectSent(page);
      await expectNoAxeViolationsInBothThemes(page, "the team's list with a sent invitation");

      await checkSendAgain(page, mailServer, link);

      await takeInvitationAction(page, invitedEmail, "Revoke");
      await expect(invitationRow(page, invitedEmail)).toHaveCount(0);
      await expect(page.getByRole("heading", { name: teamName, level: 2 })).toBeFocused();
    } finally {
      await mailServer.close();
    }
  });

  test("TM-09.1 TM-09.4 a guest's invitation is mailed and sent again in Manage access", async ({
    page,
  }) => {
    const mailServer = await startFakeMailServer();
    try {
      await page.setViewportSize({ width: 1600, height: 1000 });
      await storeOnlineShop(page);
      await turnEmailOn(page.request, mailServer.port);
      await openOnlineShop(page);
      await openManageAccess(page);
      await inviteGuestButton(page).click();
      await inviteDialog(page).getByLabel("Email").fill(invitedEmail);
      await inviteDialog(page).getByRole("button", { name: "Send invitation" }).click();
      await expect(invitationLinkDialog(page)).toContainText(
        `We are sending it to ${invitedEmail}.`,
      );
      const link = await takeLink(page);
      await expect(inviteGuestButton(page)).toBeFocused();
      expect(await mailHoldsLink(mailServer, 1, link)).toBe(true);
      await expect(mailStatus(page, invitedEmail)).toHaveText(/(Waiting|Sent)$/);

      await checkSendAgain(page, mailServer, link);
      await expectPeopleFitAPhone(page);
      await expectNoAxeViolationsInBothThemes(page, "the guests with a mailed invitation");
      await page.setViewportSize({ width: 1600, height: 1000 });

      await takeInvitationAction(page, invitedEmail, "Revoke");
      await expect(guestInvitation(page, invitedEmail)).toHaveCount(0);
      await expect(guestsHeading(page)).toBeFocused();
    } finally {
      await mailServer.close();
    }
  });

  test("TM-09.4 SV-11.6 an invitation to the instance the mail server refuses is listed as Not sent", async ({
    page,
  }) => {
    const mailServer = await startFakeMailServer("550 5.7.1 Not from here");
    try {
      await setUpThroughApi(page.request);
      await turnEmailOn(page.request, mailServer.port);
      await page.goto("/settings/users");
      // Once the list is there, the page knows that email is on.
      await expect(page.getByText("Nobody has an invitation that is still open.")).toBeVisible();
      await page.getByRole("button", { name: "Invite a person" }).press("Enter");
      await page.getByRole("dialog").getByLabel("Email").fill(invitedEmail);
      await page
        .getByRole("dialog")
        .getByRole("button", { name: "Send invitation" })
        .press("Enter");
      await expect(invitationLinkDialog(page)).toContainText(
        `We are sending it to ${invitedEmail}.`,
      );
      const link = await takeLink(page);
      await expect(async () => {
        await page.reload();
        await expect(mailStatus(page, invitedEmail)).toHaveText(/Not sent$/, { timeout: 1000 });
      }).toPass({ timeout: 20_000 });
      // The mail server's answer is for the admin's test mail and the log alone.
      await expect(page.locator("body")).not.toContainText("Not from here");
      // The link still works, whatever became of the mail.
      expect(await statusOfLink(page.request, link)).toBe(200);
      await page.setViewportSize({ width: 360, height: 700 });
      await expectNoSidewaysScroll(page);
      await expectNoAxeViolationsInBothThemes(page, "the instance's list with a refused mail");
    } finally {
      await mailServer.close();
    }
  });
});

/** The list says Sent; the page is loaded again while the mail server's answer is on its way. */
async function expectSent(page: Page): Promise<void> {
  await expect(async () => {
    await page.reload();
    await expect(mailStatus(page, invitedEmail)).toHaveText(/Sent$/, { timeout: 1000 });
  }).toPass({ timeout: 20_000 });
}

test("TM-09.2 without SMTP the three places give a link to copy and say nothing of email", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await storeOnlineShop(page);
  const teamId = await createTeam(page.request, teamName);
  const saysNothingOfMail = async () => {
    await expect(page.getByText(/by email|sending it|No email went out/)).toHaveCount(0);
    await expect(page.locator("[data-email-status]")).toHaveCount(0);
    await expect(invitationMenuButton(page, invitedEmail)).toHaveCount(0);
  };

  for (const { address, opener } of [
    { address: `/settings/teams/${teamId}`, opener: "Invite" },
    { address: "/settings/users", opener: "Invite a person" },
  ]) {
    await page.goto(address);
    await page.getByRole("button", { name: opener, exact: true }).press("Enter");
    await page.getByRole("dialog").getByLabel("Email").fill(invitedEmail);
    await saysNothingOfMail();
    await page.getByRole("dialog").getByRole("button", { name: "Create link" }).press("Enter");
    await expect(invitationLinkDialog(page)).toContainText(`Give this link to ${invitedEmail}.`);
    await expect(
      invitationLinkDialog(page).getByRole("button", { name: "Copy link" }),
    ).toBeVisible();
    await saysNothingOfMail();
    expect(await statusOfLink(page.request, await takeLink(page))).toBe(200);
    await expect(
      page.getByRole("button", { name: `Revoke the invitation of ${invitedEmail}` }),
    ).toBeVisible();
    await saysNothingOfMail();
  }

  await openOnlineShop(page);
  await openManageAccess(page);
  const guestLink = await inviteGuest(page, invitedEmail, "Can view");
  expect(await statusOfLink(page.request, guestLink)).toBe(200);
  await saysNothingOfMail();
});
