// Confirming an email with the link of a mail (AC-06.1), against the real binary and a mail server
// inside the test.
import type { APIRequestContext, Page } from "@playwright/test";

import { expectNoSidewaysScroll } from "../e2e/invitation-mails-pages";
import { expectNoAxeViolationsInBothThemes } from "../e2e/shared-view-pages";
import {
  admin,
  member,
  openSignUpThroughApi,
  placesKeeping,
  setUpThroughApi,
  signedInUser,
  signInPage,
  signUpMemberInPage,
} from "./account-steps";
import { linkOfMail, mailTest as test, recordRequests, turnEmailOn } from "./mail-steps";
import { expect } from "./server-fixture";

const confirmation = (page: Page) => page.getByTestId("email-confirmation");
const outcome = (page: Page) => page.getByTestId("account-page-outcome");
const settingsNavigation = (page: Page) =>
  page.getByRole("navigation", { name: "Settings sections" });

async function isEmailConfirmed(request: APIRequestContext): Promise<boolean> {
  const answer = await request.get("/api/account");
  expect(answer.status()).toBe(200);
  return ((await answer.json()) as { user: { email_confirmed: boolean } }).user.email_confirmed;
}

/** The member asks for the mail through the API, signed in with the page's cookie. */
async function askForConfirmation(page: Page): Promise<void> {
  expect((await page.request.post("/api/account/email-confirmation")).status()).toBe(202);
}

/** Types the member's email and password on /login, which the page shows. */
async function signInAsMember(page: Page): Promise<void> {
  await page.getByLabel("Email").fill(member.email);
  await page.getByLabel("Password").fill(member.password);
  await page.keyboard.press("Enter");
}

test.describe("with email on", () => {
  test.use({ hasPublicUrl: true });

  test.beforeEach(async ({ page, request, mailServer }) => {
    await setUpThroughApi(request);
    await turnEmailOn(request, mailServer);
    await openSignUpThroughApi(request, true);
    await signUpMemberInPage(page);
  });

  test("AC-06.1 the account page sends the mail, and its link confirms the email once", async ({
    page,
    server,
    mailServer,
  }) => {
    await page.goto("/settings/account");
    await expect(confirmation(page)).toContainText(`${member.email} is not confirmed.`);
    await expectNoAxeViolationsInBothThemes(page, "an email that is not confirmed");
    const sendButton = page.getByRole("button", { name: "Send confirmation" });
    await sendButton.focus();
    await page.keyboard.press("Enter");
    await expect(confirmation(page).getByRole("status")).toContainText(
      `An email with a link is on its way to ${member.email}.`,
    );
    await expect(page.getByRole("button", { name: "Send again" })).toBeFocused();

    const link = await linkOfMail(mailServer, 1, "/confirm-email");
    expect(mailServer.mails[0]).toContain(`To: ${member.email}`);
    const token = new URL(link).hash.slice(1);
    expect(token.length).toBeGreaterThan(40);
    const addresses = recordRequests(page);
    await page.goto(link);
    await expect(outcome(page)).toHaveText(`${member.email} is confirmed.`);
    await expect(outcome(page)).toBeFocused();
    await expect(page).toHaveURL(`${server.origin}/confirm-email`);
    expect(await placesKeeping(page, token)).toEqual([]);
    expect(addresses).toContain(`${server.origin}/api/account/email-confirmation`);
    expect(addresses.some((address) => address.includes(token))).toBe(false);
    await expectNoAxeViolationsInBothThemes(page, "/confirm-email with a confirmed email");

    await page.goto("/settings/account");
    await expect(confirmation(page)).toHaveText(`${member.email} is confirmed.`);
    await expect(page.getByRole("button", { name: "Send confirmation" })).toHaveCount(0);

    await page.goto(link);
    await expect(outcome(page)).toContainText(`This link does not work for ${member.email}.`);
    expect(await isEmailConfirmed(page.request)).toBe(true);
  });

  test("AC-06.1 signed out the link asks to sign in first and works after it", async ({
    page,
    server,
    mailServer,
  }) => {
    await askForConfirmation(page);
    const link = await linkOfMail(mailServer, 1, "/confirm-email");
    const token = new URL(link).hash.slice(1);
    await page.request.post("/api/auth/sign-out");

    const addresses = recordRequests(page);
    await page.goto(link);
    await expect(outcome(page)).toContainText("Sign in with the account this link was sent for.");
    await expect(page).toHaveURL(`${server.origin}/confirm-email`);
    expect(await placesKeeping(page, token)).toEqual(["session storage"]);
    await expectNoAxeViolationsInBothThemes(page, "/confirm-email signed out");

    await page.getByRole("link", { name: "Sign in" }).click();
    await signInAsMember(page);
    await expect(page).toHaveURL(`${server.origin}/confirm-email`);
    await expect(outcome(page)).toHaveText(`${member.email} is confirmed.`);
    expect(await isEmailConfirmed(page.request)).toBe(true);
    expect(await placesKeeping(page, token)).toEqual([]);
    expect(addresses.some((address) => address.includes(token))).toBe(false);
  });

  test("AC-06.1 signed in as somebody else the link confirms nothing, and still works for its account", async ({
    page,
    request,
    server,
    mailServer,
  }) => {
    await askForConfirmation(page);
    const link = await linkOfMail(mailServer, 1, "/confirm-email");
    await signInPage(page, admin);

    await page.goto(link);
    await expect(outcome(page)).toContainText(`This link does not work for ${admin.email}.`);
    expect(await isEmailConfirmed(request)).toBe(false);
    await page.setViewportSize({ width: 360, height: 700 });
    await expectNoSidewaysScroll(page);
    await expectNoAxeViolationsInBothThemes(page, "/confirm-email with somebody else's link");

    await page.getByRole("button", { name: "Sign in with another account" }).click();
    // Exactly this name: the button just clicked begins with it, and stays until the session ended.
    await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
    expect(await signedInUser(page)).toBeNull();
    await signInAsMember(page);
    await expect(page).toHaveURL(`${server.origin}/confirm-email`);
    await expect(outcome(page)).toHaveText(`${member.email} is confirmed.`);
    expect(await isEmailConfirmed(request)).toBe(false);
  });

  test("AC-06.1 a fourth mail in an hour is refused with the time to wait", async ({
    page,
    mailServer,
  }) => {
    for (let mailNumber = 1; mailNumber <= 3; mailNumber += 1) {
      await askForConfirmation(page);
    }
    await linkOfMail(mailServer, 3, "/confirm-email");
    await page.goto("/settings/account");
    await page.getByRole("button", { name: "Send confirmation" }).click();
    await expect(confirmation(page).getByRole("alert")).toContainText("You can try again in");
    await expect(confirmation(page).getByRole("status")).toBeEmpty();
  });

  test("AC-06.1 a page without a link asks for the one of the mail", async ({ page }) => {
    await page.goto("/confirm-email");
    await expect(outcome(page)).toContainText("This page needs the link from the email.");
    await page.getByRole("link", { name: "Open account settings" }).click();
    await expect(confirmation(page)).toBeVisible();
  });
});

test("AC-06.1 AC-06.5 without email the settings say nothing of confirming and notifications", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  await page.goto("/settings/notifications");
  await expect(page).toHaveURL(/\/settings\/account$/);
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue(admin.email);
  await expect(settingsNavigation(page).getByRole("link", { name: "Teams" })).toBeVisible();
  await expect(settingsNavigation(page).getByRole("link", { name: "Notifications" })).toHaveCount(
    0,
  );
  await expect(confirmation(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Send confirmation" })).toHaveCount(0);
});
