// The mails about discussions (DS-09.7), against the real binary and a mail server inside the test: the
// switches of both kinds, the whole way from a guest's question to the owner's answer, and a server
// without email. The rules of who gets a mail and when have their Rust tests.
import type { Page } from "@playwright/test";

import { shareShopWithMember } from "./access-steps";
import { admin, openSignUpThroughApi } from "./account-steps";
import { onlineShopId, openOnlineShop, storeOnlineShop } from "./diagram-steps";
import {
  answerField,
  discussionRow,
  discussionsPanel,
  discussionsTab,
  messageShown,
  newDiscussionField,
  openDiscussionsTab,
  panelButton,
  startDiscussionThroughApi,
} from "./discussion-steps";
import { plainTextOf } from "./fake-mail-server";
import { makeGuest } from "./guest-steps";
import { confirmEmail, linkOfMail, mailTest as test, turnEmailOn } from "./mail-steps";
import { expect } from "./server-fixture";
import { openVisitorPage } from "./sharing-steps";
import { cleo, signUpInPage } from "./team-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

const question = "Why two totals?";

/** A mail about a discussion waits two minutes on the server; the rest is for a slow runner. */
const longestWaitForMail = 180_000;

const mentionSwitch = (page: Page) => page.getByRole("switch", { name: "Mentions" });
const replySwitch = (page: Page) =>
  page.getByRole("switch", { name: "New messages in discussions" });
const settingsNavigation = (page: Page) =>
  page.getByRole("navigation", { name: "Settings sections" });

test.describe("with email on", () => {
  test.use({ hasPublicUrl: true });

  test("DS-09.7 AC-06.5 AC-06.6 a guest asks, the owner follows the mail and answers with a mention, and turns the mails off", async ({
    page,
    browser,
    server,
    mailServer,
  }) => {
    test.setTimeout(300_000);
    // The page is the owner of a personal diagram. Everybody is there before email is on, so that the
    // invitation sends no mail.
    await storeOnlineShop(page);
    await openSignUpThroughApi(page.request, true);
    const guestPage = await openVisitorPage(browser, server.origin);
    await signUpInPage(guestPage, cleo);
    await makeGuest(page.request, guestPage, onlineShopId, "comment");
    await turnEmailOn(page.request, mailServer);
    await confirmEmail(page.request, mailServer, 1);

    await openOnlineShop(guestPage);
    await openDiscussionsTab(guestPage);
    await panelButton(guestPage, "New discussion").click();
    await newDiscussionField(guestPage).fill(question);
    await panelButton(guestPage, "Send").click();
    await expect(messageShown(guestPage, question)).toContainText(cleo.name);

    // While the mail waits, the owner chooses what they get.
    await page.goto("/settings/notifications");
    await expect(mentionSwitch(page)).toBeChecked();
    await expect(replySwitch(page)).toBeChecked();
    await mentionSwitch(page).focus();
    await page.keyboard.press("Space");
    await expect(page.getByTestId("notifications-saved")).toHaveText("Saved.");
    await page.reload();
    await expect(mentionSwitch(page)).not.toBeChecked();
    await expect(replySwitch(page)).toBeChecked();

    await expect.poll(() => mailServer.mails.length, { timeout: longestWaitForMail }).toBe(2);
    const discussionLink = await linkOfMail(mailServer, 2, "/d/");
    const unsubscribeLink = await linkOfMail(mailServer, 2, "/unsubscribe");
    const mail = mailServer.mails[1] ?? "";
    const mailText = plainTextOf(mail);
    expect(mail.includes(admin.email)).toBe(true);
    expect(mailText.includes(`${cleo.name} wrote in a discussion of the diagram Online shop`)).toBe(
      true,
    );
    expect(mailText.includes(question)).toBe(false);

    await page.goto(discussionLink);
    await expect(messageShown(page, question)).toContainText(cleo.name);
    await answerField(page).focus();
    await page.keyboard.type("@cle");
    await discussionsPanel(page)
      .getByRole("listbox", { name: "People to mention" })
      .getByRole("option", { name: cleo.name, exact: true })
      .click();
    await page.keyboard.type("one is a copy.");
    await panelButton(page, "Send").click();

    // The guest has had the discussion open all the time.
    const answer = messageShown(guestPage, "one is a copy.");
    await expect(answer).toContainText(admin.name);
    await expect(answer.locator("[data-mention=reader]")).toHaveText([`@${cleo.name}`]);

    await page.goto(unsubscribeLink);
    await expect(page.getByRole("main")).toContainText(
      "Stop getting an email when somebody writes in your discussions?",
    );
    await page.getByRole("button", { name: "Turn off" }).click();
    await expect(page.getByTestId("account-page-outcome")).toHaveText(
      "You no longer get an email when somebody writes in your discussions.",
    );
    await page.getByRole("link", { name: "Open notification settings" }).click();
    await expect(replySwitch(page)).not.toBeChecked();
    await expect(mentionSwitch(page)).not.toBeChecked();
    await expect(page.getByRole("switch", { name: "Diagrams shared with you" })).toBeChecked();
    await guestPage.context().close();
  });
});

test("DS-09.7 DS-03.6 without email there are no switches, and a mention still shows as unread", async ({
  page,
  request,
}) => {
  const memberId = await shareShopWithMember(page, request, "comment");
  await startDiscussionThroughApi(request, question);
  await startDiscussionThroughApi(request, `Ask @{${memberId}} about it.`);

  await page.goto("/settings/notifications");
  await expect(page).toHaveURL(/\/settings\/account$/);
  await expect(settingsNavigation(page).getByRole("link", { name: "Teams" })).toBeVisible();
  await expect(settingsNavigation(page).getByRole("link", { name: "Notifications" })).toHaveCount(
    0,
  );

  // What was there before the first look counts as read, but not a mention.
  await openOnlineShop(page);
  await expect(discussionsTab(page)).toHaveAccessibleName(/^Discussions\s*1\s*unread$/);
  await openDiscussionsTab(page);
  await expect(discussionRow(page, "about it.").locator("[data-unread-dot]")).toBeVisible();
  await expect(discussionRow(page, question)).toBeVisible();
  await expect(discussionRow(page, question).locator("[data-unread-dot]")).toHaveCount(0);
});
