// A new password by mail (AC-05) on /login, /forgot-password and /reset-password, against the real
// binary and a mail server inside the test. Passwords are built at run time. No failure message
// shows a token: addresses and storage are checked with a yes or no.
import type { APIRequestContext, Page } from "@playwright/test";

import { expectNoAxeViolationsInBothThemes } from "../e2e/shared-view-pages";
import {
  admin,
  member,
  openSignUpThroughApi,
  setUpThroughApi,
  signedInUser,
  signInPage,
} from "./account-steps";
import { type FakeMailServer, plainTextOf, startFakeMailServer } from "./fake-mail-server";
import { expect, test as serverTest } from "./server-fixture";

const newPassword = "copper kettle ".repeat(2);

const linkSentText = "If this address has an account here, a mail with a link is on its way.";
const emailOffText = "This instance does not send email. Ask its admin to reset your password.";
const passwordChangedText = "Your password is changed. Sign in with it.";

/** Each test's own mail server, which its server sends to once `turnEmailOn` ran. */
const test = serverTest.extend<{ mailServer: FakeMailServer }>({
  // eslint-disable-next-line no-empty-pattern -- Playwright reads the fixtures from this pattern
  mailServer: async ({}, use) => {
    const mailServer = await startFakeMailServer();
    await use(mailServer);
    await mailServer.close();
  },
});

/** Turns email on as the admin, whose cookie `request` holds. */
async function turnEmailOn(request: APIRequestContext, mailServer: FakeMailServer): Promise<void> {
  const answer = await request.put("/api/instance/email", {
    data: {
      enabled: true,
      host: "127.0.0.1",
      port: mailServer.port,
      security: "none",
      sender_address: "diagrams@example.com",
    },
  });
  expect(answer.status()).toBe(200);
}

/** The link of the newest mail, once `mailCount` mails have come. */
async function linkOfMail(mailServer: FakeMailServer, mailCount = 1): Promise<string> {
  await expect.poll(() => mailServer.mails.length).toBe(mailCount);
  const link = plainTextOf(mailServer.mails.at(-1) ?? "").match(/https?:\/\/\S+/)?.[0];
  if (link === undefined) {
    throw new Error("the mail has no link");
  }
  return link;
}

async function askForLink(request: APIRequestContext, email: string): Promise<void> {
  const answer = await request.post("/api/auth/password-reset", { data: { email } });
  expect(answer.status()).toBe(202);
}

/** Every address, `Referer` and `Origin` the page's requests held from now on. */
function recordRequests(page: Page): string[] {
  const addresses: string[] = [];
  page.on("request", (request) => {
    const { referer = "", origin = "" } = request.headers();
    addresses.push(request.url(), referer, origin);
  });
  return addresses;
}

/** Where the tab keeps the token, by name; the token itself is in no message. */
function placesKeeping(page: Page, token: string): Promise<string[]> {
  return page.evaluate((text) => {
    const keptTexts = {
      "local storage": JSON.stringify({ ...localStorage }),
      "session storage": JSON.stringify({ ...sessionStorage }),
      "the history entry": JSON.stringify(history.state),
    };
    return Object.entries(keptTexts)
      .filter(([, keptText]) => keptText.includes(text))
      .map(([place]) => place);
  }, token);
}

const passwordField = (page: Page) => page.getByLabel("New password");
const setPasswordButton = (page: Page) => page.getByRole("button", { name: "Set password" });

test.describe("with a public URL", () => {
  test.use({ hasPublicUrl: true });

  test("AC-05.1 AC-05.5 a forgotten password is replaced with the link of a mail, and no address holds the token", async ({
    page,
    request,
    server,
    mailServer,
  }) => {
    await setUpThroughApi(request);
    await turnEmailOn(request, mailServer);

    await page.goto("/login");
    await page.getByRole("link", { name: "Forgot password" }).click();
    await expect(page).toHaveURL(`${server.origin}/forgot-password`);
    await expect(page.getByLabel("Email")).toBeFocused();
    await expectNoAxeViolationsInBothThemes(page, "/forgot-password");
    await page.getByLabel("Email").fill(admin.email);
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("account-page-outcome")).toContainText(linkSentText);
    await expect(page.getByTestId("account-page-outcome")).toBeFocused();

    const link = await linkOfMail(mailServer);
    const token = new URL(link).hash.slice(1);
    expect(token.length).toBeGreaterThan(40);
    const addresses = recordRequests(page);
    await page.goto(link);
    await expect(passwordField(page)).toBeFocused();
    await expect(page).toHaveURL(`${server.origin}/reset-password`);
    expect(await placesKeeping(page, token)).toEqual([]);
    await expectNoAxeViolationsInBothThemes(page, "/reset-password");

    // A password that breaks the rule leaves the link working.
    await passwordField(page).fill("short");
    await page.keyboard.press("Enter");
    await expect(page.locator("#password-error")).toHaveText("Use 12 to 128 characters.");
    await expect(passwordField(page)).toBeFocused();
    await passwordField(page).fill(newPassword);
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(`${server.origin}/login`);
    await expect(page.getByTestId("password-changed")).toHaveText(passwordChangedText);
    await expectNoAxeViolationsInBothThemes(page, "/login after a reset");
    expect(await signedInUser(page)).toBeNull();
    // Every session of the account has ended, the one that turned email on too.
    expect((await request.get("/api/auth/session")).status()).toBe(401);

    await page.getByLabel("Email").fill(admin.email);
    await page.getByLabel("Password").fill(newPassword);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`${server.origin}/`);
    expect(await signedInUser(page)).toMatchObject({ email: admin.email });

    expect(addresses).toContain(`${server.origin}/api/auth/password-reset`);
    expect(addresses.some((address) => address.includes(token))).toBe(false);
    const serverHost = new URL(server.origin).host;
    const otherHosts = addresses
      .filter((address) => /^https?:/.test(address))
      .map((address) => new URL(address).host)
      .filter((host) => host !== serverHost);
    expect(otherHosts).toEqual([]);
  });

  test("AC-05.1 the page says the same after an address without an account", async ({
    page,
    request,
    mailServer,
  }) => {
    await setUpThroughApi(request);
    await turnEmailOn(request, mailServer);
    const shownTexts: string[] = [];
    for (const email of ["nobody@example.com", admin.email]) {
      await page.goto("/forgot-password");
      await page.getByLabel("Email").fill(email);
      await page.getByRole("button", { name: "Send link" }).click();
      await expect(page.getByTestId("account-page-outcome")).toContainText(linkSentText);
      shownTexts.push(await page.getByRole("main").innerText());
    }
    expect(shownTexts[0]).toBe(shownTexts[1]);
    await linkOfMail(mailServer);
    expect(mailServer.mails[0]).toContain(`To: ${admin.email}`);

    await page.getByRole("button", { name: "Ask again" }).click();
    await expect(page.getByLabel("Email")).toBeFocused();
    await expect(page.getByLabel("Email")).toHaveValue(admin.email);
    await page.getByLabel("Email").fill("no address");
    await page.keyboard.press("Enter");
    await expect(page.locator("#email-error")).toBeVisible();
    await expect(page.getByLabel("Email")).toBeFocused();
  });

  test("AC-05.5 a used link and a page without one offer to ask for a new link", async ({
    page,
    request,
    server,
    mailServer,
  }) => {
    await setUpThroughApi(request);
    await turnEmailOn(request, mailServer);
    await askForLink(request, admin.email);
    const link = await linkOfMail(mailServer);
    const used = await request.put("/api/auth/password-reset", {
      data: { token: new URL(link).hash.slice(1), password: newPassword },
    });
    expect(used.status()).toBe(200);

    await page.goto(link);
    await passwordField(page).fill(admin.password);
    await setPasswordButton(page).click();
    await expect(page.getByTestId("account-page-outcome")).toContainText(
      "This link does not work.",
    );
    await expect(passwordField(page)).toHaveCount(0);
    await expectNoAxeViolationsInBothThemes(page, "/reset-password with a used link");

    await page.reload();
    await expect(page.getByTestId("account-page-outcome")).toContainText(
      "This page needs the link from the mail.",
    );
    await page.getByRole("link", { name: "Ask for a new link" }).click();
    await expect(page).toHaveURL(`${server.origin}/forgot-password`);
    await expect(page.getByLabel("Email")).toBeVisible();
  });

  test("AC-05.5 the link works in a browser signed in to another account, and in the open page", async ({
    page,
    request,
    server,
    mailServer,
  }) => {
    await setUpThroughApi(request);
    await turnEmailOn(request, mailServer);
    await openSignUpThroughApi(request, true);
    expect((await page.request.post("/api/auth/sign-up", { data: member })).status()).toBe(201);
    await signInPage(page, member);
    await askForLink(request, admin.email);
    const link = await linkOfMail(mailServer);

    await page.goto("/reset-password");
    await expect(page.getByTestId("account-page-outcome")).toBeVisible();
    // Only what follows the `#` changes, so the browser loads nothing.
    await page.goto(link);
    await expect(passwordField(page)).toBeFocused();
    await expect(page).toHaveURL(`${server.origin}/reset-password`);
    expect(await placesKeeping(page, new URL(link).hash.slice(1))).toEqual([]);
    await passwordField(page).fill(newPassword);
    await setPasswordButton(page).click();

    // The page stays on /login, although the member is still signed in.
    await expect(page.getByTestId("password-changed")).toHaveText(passwordChangedText);
    expect(await signedInUser(page)).toMatchObject({ email: member.email });
    await page.getByLabel("Email").fill(admin.email);
    await page.getByLabel("Password").fill(newPassword);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`${server.origin}/`);
    expect(await signedInUser(page)).toMatchObject({ email: admin.email });
  });
});

test("AC-05.1 with email off /login has no link, and /forgot-password names the admin", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  const publicAnswer = page.waitForResponse("**/api/instance/public");
  await page.goto("/login");
  await publicAnswer;
  // The playground's link is there once the page has its answers.
  await expect(page.getByRole("link", { name: "Try without an account" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Forgot password" })).toHaveCount(0);

  await page.goto("/forgot-password");
  await expect(page.getByTestId("account-page-outcome")).toHaveText(emailOffText);
  await expect(page.getByLabel("Email")).toHaveCount(0);
  await expectNoAxeViolationsInBothThemes(page, "/forgot-password with email off");
  await page.getByRole("link", { name: "Back to sign in" }).click();
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
});
