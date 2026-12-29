// The switches for a person's emails (AC-06.5) and the link in each that turns its kind off (AC-06.6),
// against the real binary and a mail server inside the test.
import type { APIRequestContext, Page } from "@playwright/test";

import { expectNoSidewaysScroll } from "../e2e/invitation-mails-pages";
import { expectNoAxeViolationsInBothThemes } from "../e2e/shared-view-pages";
import { grantLevel, type Level, removeLevel, shareShopWithMember } from "./access-steps";
import { member, placesKeeping, signInPage } from "./account-steps";
import { type FakeMailServer, plainTextOf } from "./fake-mail-server";
import { linkOfMail, mailTest as test, recordRequests, turnEmailOn } from "./mail-steps";
import { expect } from "./server-fixture";

const sharedSwitch = (page: Page) => page.getByRole("switch", { name: "Diagrams shared with you" });
const acceptedSwitch = (page: Page) => page.getByRole("switch", { name: "Accepted invitations" });
const outcome = (page: Page) => page.getByTestId("account-page-outcome");

/** Whether the page's person gets each kind, as the server has it. */
async function storedSwitches(page: Page): Promise<unknown> {
  const answer = await page.request.get("/api/account/notifications");
  expect(answer.status()).toBe(200);
  return answer.json();
}

/**
 * Email is on, and the page is signed in as the member of a team, whose address is confirmed with the
 * first mail. Returns the member's id.
 */
async function openWithConfirmedMember(
  page: Page,
  request: APIRequestContext,
  mailServer: FakeMailServer,
): Promise<string> {
  const memberId = await shareShopWithMember(page, request, "view");
  await turnEmailOn(request, mailServer);
  expect((await page.request.post("/api/account/email-confirmation")).status()).toBe(202);
  const link = await linkOfMail(mailServer, 1, "/confirm-email");
  const confirmed = await page.request.put("/api/account/email-confirmation", {
    data: { token: new URL(link).hash.slice(1) },
  });
  expect(confirmed.status()).toBe(204);
  return memberId;
}

/** Shares the shop with the member once more, which is a first direct grant again. */
async function shareAgain(
  request: APIRequestContext,
  memberId: string,
  level: Level,
): Promise<void> {
  await removeLevel(request, memberId);
  await grantLevel(request, memberId, level);
}

test.use({ hasPublicUrl: true });

test("AC-06.5 a kind turned off sends nothing until it is on again, and the choice stays after a reload", async ({
  page,
  request,
  mailServer,
}) => {
  const memberId = await openWithConfirmedMember(page, request, mailServer);
  await page.goto("/settings/account");
  await page
    .getByRole("navigation", { name: "Settings sections" })
    .getByRole("link", { name: "Notifications" })
    .click();
  await expect(sharedSwitch(page)).toBeChecked();
  await expect(acceptedSwitch(page)).toBeChecked();
  await expect(page.getByTestId("email-confirmation")).toHaveCount(0);

  await sharedSwitch(page).focus();
  await page.keyboard.press("Space");
  await expect(page.getByTestId("notifications-saved")).toHaveText("Saved.");
  await expect(sharedSwitch(page)).toBeFocused();
  await page.reload();
  await expect(sharedSwitch(page)).not.toBeChecked();
  await expect(acceptedSwitch(page)).toBeChecked();
  await expectNoAxeViolationsInBothThemes(page, "/settings/notifications");
  await page.setViewportSize({ width: 360, height: 700 });
  await expectNoSidewaysScroll(page);

  await shareAgain(request, memberId, "view");
  await sharedSwitch(page).click();
  await expect(page.getByTestId("notifications-saved")).toHaveText("Saved.");
  await shareAgain(request, memberId, "comment");
  // Mails go out in their order, so the one that was turned off would have come before this one.
  await linkOfMail(mailServer, 2, "/d/");
  expect(plainTextOf(mailServer.mails[1] ?? "").includes("comment")).toBe(true);
});

test("AC-06.5 a change the server refuses is taken back", async ({ page, request, mailServer }) => {
  await openWithConfirmedMember(page, request, mailServer);
  await page.goto("/settings/notifications");
  await expect(sharedSwitch(page)).toBeChecked();
  await page.route("**/api/account/notifications", (route) => route.abort());
  await sharedSwitch(page).click();
  await expect(page.getByRole("alert")).toContainText("Could not reach the server.");
  await expect(sharedSwitch(page)).toBeChecked();
  await page.unroute("**/api/account/notifications");
  expect(await storedSwitches(page)).toMatchObject({ diagram_shared: true });
});

test("AC-06.5 the page says that nothing is sent to an email that is not confirmed", async ({
  page,
  request,
  mailServer,
}) => {
  await shareShopWithMember(page, request, "view");
  await turnEmailOn(request, mailServer);
  await page.goto("/settings/notifications");
  await expect(page.getByTestId("email-confirmation")).toContainText(
    `${member.email} is not confirmed.`,
  );
  await page.getByRole("button", { name: "Send confirmation" }).click();
  await linkOfMail(mailServer, 1, "/confirm-email");
});

test("AC-06.6 the link of a mail turns its kind off signed out, once its button is pressed", async ({
  page,
  request,
  server,
  mailServer,
}) => {
  const memberId = await openWithConfirmedMember(page, request, mailServer);
  await shareAgain(request, memberId, "view");
  const link = await linkOfMail(mailServer, 2, "/unsubscribe");
  const token = new URL(link).hash.slice(1);
  await page.request.post("/api/auth/sign-out");

  const addresses = recordRequests(page);
  await page.goto(link);
  await expect(page.getByRole("main")).toContainText(
    "Stop getting an email when somebody gives you access to a diagram?",
  );
  await expect(page).toHaveURL(`${server.origin}/unsubscribe`);
  expect(await placesKeeping(page, token)).toEqual([]);
  await expectNoAxeViolationsInBothThemes(page, "/unsubscribe");
  await page.setViewportSize({ width: 360, height: 700 });
  await expectNoSidewaysScroll(page);

  // Opening the page changed nothing.
  await signInPage(page, member);
  expect(await storedSwitches(page)).toMatchObject({
    diagram_shared: true,
    invitation_accepted: true,
  });
  await page.request.post("/api/auth/sign-out");

  await page.getByRole("button", { name: "Turn off" }).press("Enter");
  await expect(outcome(page)).toHaveText(
    "You no longer get an email when somebody gives you access to a diagram.",
  );
  await expect(outcome(page)).toBeFocused();
  expect(addresses).toContain(`${server.origin}/api/unsubscribe`);
  expect(addresses.some((address) => address.includes(token))).toBe(false);
  await signInPage(page, member);
  expect(await storedSwitches(page)).toMatchObject({
    diagram_shared: false,
    invitation_accepted: true,
  });

  await page.getByRole("link", { name: "Open notification settings" }).click();
  await expect(sharedSwitch(page)).not.toBeChecked();
});

test("AC-06.6 a changed link and a page without one turn nothing off", async ({
  page,
  request,
  mailServer,
}) => {
  const memberId = await openWithConfirmedMember(page, request, mailServer);
  await shareAgain(request, memberId, "view");
  const link = await linkOfMail(mailServer, 2, "/unsubscribe");
  // The same signature under the other kind.
  await page.goto(link.replace("#diagram_shared.", "#invitation_accepted."));
  await page.getByRole("button", { name: "Turn off" }).click();
  await expect(outcome(page)).toContainText("This link does not work.");
  expect(await storedSwitches(page)).toMatchObject({
    diagram_shared: true,
    invitation_accepted: true,
  });

  await page.reload();
  await expect(outcome(page)).toContainText("This page needs the link from the email.");
});
