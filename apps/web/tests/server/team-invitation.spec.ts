// The invitation page (/invite) of the server build against the real binary (TM-01.3 to TM-01.5).
// Each test starts its own fresh server (server-fixture.ts); the admin invites with `request`,
// whose cookies are the admin's own, so the page starts signed out.
import type { Page } from "@playwright/test";

import { expectNoAxeViolationsInBothThemes } from "../e2e/shared-view-pages";
import {
  admin,
  member,
  openSignUpThroughApi,
  placesKeeping,
  setUpThroughApi,
  signedInUser,
  signInPage,
} from "./account-steps";
import { skipWithoutDesignPreview } from "./design-preview-steps";
import { expect, test } from "./server-fixture";
import {
  invitationDetail,
  inviteThroughApi,
  recordAddresses,
  teamEmails,
  teamName,
} from "./team-invitation-steps";

const joinButton = (page: Page) => page.getByRole("button", { name: "Join", exact: true });
const keptToken = (page: Page) =>
  page.evaluate(() => sessionStorage.getItem("dbtablesketch.invitation-token"));

/** Makes the member's account while sign-up is open, then closes it again. */
async function makeMemberAccount(page: Page, request: Page["request"]): Promise<void> {
  await openSignUpThroughApi(request, true);
  const answer = await page.request.post("/api/auth/sign-up", { data: member });
  expect(answer.status()).toBe(201);
  await openSignUpThroughApi(request, false);
}

async function signOutPage(page: Page): Promise<void> {
  expect((await page.request.post("/api/auth/sign-out")).ok()).toBe(true);
}

test("TM-01.3 TM-01.5 a signed-out person creates the invited account and joins, and no request holds the token", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);
  const { teamId, link, token } = await inviteThroughApi(request);
  const addresses = recordAddresses(page);

  await page.goto(link);
  await expect(page.getByRole("heading", { name: `Join ${teamName}` })).toBeVisible();
  await expect(page).toHaveURL(`${server.origin}/invite`);
  // The tab keeps it until it is used or declined; the address and its history entry do not.
  await expect.poll(() => placesKeeping(page, token)).toEqual(["session storage"]);
  await expect(invitationDetail(page, "Team")).toHaveText(teamName);
  await expect(invitationDetail(page, "Invited by")).toHaveText(admin.name);
  await expect(invitationDetail(page, "Role")).toHaveText("Member");
  await expect(invitationDetail(page, "Invited email")).toHaveText(member.email);
  await expect(page.getByRole("link", { name: "Sign in", exact: true })).toBeVisible();

  // Public sign-up is closed on a new instance (SV-05.5).
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByLabel("Name")).toBeFocused();
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue(member.email);
  await expect(page.getByLabel("Email", { exact: true })).not.toBeEditable();
  await page.getByLabel("Name").fill(member.name);
  await page.getByLabel("Password").fill(member.password);
  await page.keyboard.press("Enter");

  await expect(joinButton(page)).toBeVisible();
  expect(await signedInUser(page)).toMatchObject({ email: member.email, role: "member" });
  expect(await teamEmails(request, teamId)).toEqual([admin.email]);
  await joinButton(page).click();

  await expect(page).toHaveURL(`${server.origin}/?team=${teamId}`);
  await expect(page.getByText(`You joined ${teamName}.`)).toBeVisible();
  expect(await teamEmails(request, teamId)).toEqual([admin.email, member.email]);
  expect(await placesKeeping(page, token)).toEqual([]);
  expect(addresses).toContain(`${server.origin}/api/invitations/accept`);
  expect(addresses.filter((address) => address.includes(token))).toEqual([]);
});

test("TM-01.3 signing in leads back to the invitation, whose token is in no address", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);
  await makeMemberAccount(page, request);
  await signOutPage(page);
  const { teamId, link, token } = await inviteThroughApi(request);
  const addresses = recordAddresses(page);

  await page.goto(link);
  await page.getByRole("link", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(`${server.origin}/login?next=%2Finvite`);
  // A reload is a request of its own, and the tab still has the invitation.
  await page.reload();
  await page.getByLabel("Email").fill(member.email);
  await page.getByLabel("Password").fill(member.password);
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(`${server.origin}/invite`);
  await joinButton(page).click();
  await expect(page).toHaveURL(`${server.origin}/?team=${teamId}`);
  expect(await teamEmails(request, teamId)).toEqual([admin.email, member.email]);
  expect(addresses.filter((address) => address.includes(token))).toEqual([]);
});

test("TM-01.4 another account sees which email was invited, and Sign out keeps the invitation", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  const { teamId, link } = await inviteThroughApi(request);
  await signInPage(page, admin);

  await page.goto(link);
  await expect(page.getByRole("main")).toContainText(
    `This invitation is for ${member.email}, and you are signed in as ${admin.email}.`,
  );
  await expect(joinButton(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Sign out" }).click();

  await expect(page.getByRole("button", { name: "Create account" })).toBeVisible();
  await expect(invitationDetail(page, "Invited email")).toHaveText(member.email);
  expect(await signedInUser(page)).toBeNull();
  expect(await teamEmails(request, teamId)).toEqual([admin.email]);
});

test("TM-01.5 without accounts by invitation there is no Create account, also when it closes meanwhile", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  const { link } = await inviteThroughApi(request);
  const closeAccounts = () =>
    request.put("/api/instance/settings", { data: { invitations_create_accounts: false } });

  await page.goto(link);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("Name").fill(member.name);
  await page.getByLabel("Password").fill(member.password);
  expect((await closeAccounts()).status()).toBe(200);
  await page.getByRole("button", { name: "Create account" }).click();

  const closedSentence = page.getByText("Creating an account is closed on this server");
  await expect(closedSentence).toBeVisible();
  expect(await signedInUser(page)).toBeNull();
  await page.reload();
  await expect(closedSentence).toBeVisible();
  await expect(page.getByRole("button", { name: "Create account" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Sign in", exact: true })).toBeVisible();
});

test("TM-01.5 an email that has an account is said at the form", async ({ page, request }) => {
  await setUpThroughApi(request);
  await makeMemberAccount(page, request);
  await signOutPage(page);
  const { link } = await inviteThroughApi(request);

  await page.goto(link);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("Name").fill(member.name);
  await page.getByLabel("Password").fill(member.password);
  await page.keyboard.press("Enter");

  await expect(page.locator('[data-field-error="email"]')).toHaveText(
    "An account with this email already exists.",
  );
  expect(await signedInUser(page)).toBeNull();
});

test("TM-01.3 a link that opens nothing says so and is forgotten, and Not now forgets one that works", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);
  const { link, token } = await inviteThroughApi(request);
  const notWorking = page.getByText("This invitation does not work.");

  await page.goto("/invite");
  await expect(notWorking).toBeVisible();
  await page.goto("/invite#unknown-token");
  await expect(notWorking).toBeVisible();
  await expect(page).toHaveURL(`${server.origin}/invite`);
  expect(await keptToken(page)).toBeNull();

  // The link pasted into the address of the open page.
  await page.goto(link);
  await expect(page.getByRole("heading", { name: `Join ${teamName}` })).toBeVisible();
  await expect(page).toHaveURL(`${server.origin}/invite`);
  await expect.poll(() => placesKeeping(page, token)).toEqual(["session storage"]);
  await page.getByRole("button", { name: "Not now" }).click();
  await expect(page).toHaveURL(`${server.origin}/login`);
  expect(await placesKeeping(page, token)).toEqual([]);
});

test("TM-01.3 axe finds nothing on the page of somebody who is signed out", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  const { link } = await inviteThroughApi(request);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(link);
  await expect(page.getByRole("button", { name: "Create account" })).toBeVisible();
  await expectNoAxeViolationsInBothThemes(page, "the invitation signed out");
});

test("TM-01.3 the page looks as in the design preview", async ({ page, request }) => {
  skipWithoutDesignPreview();
  await setUpThroughApi(request);
  const { link } = await inviteThroughApi(request);
  await page.emulateMedia({ reducedMotion: "reduce" });
  // The server lets only a signed-in person open the preview, so the signed-in page is compared.
  await makeMemberAccount(page, request);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    const images: Buffer[] = [];
    for (const address of [link, "/design-preview/invitation/signed-in"]) {
      // Away first, so the link's `#` is a page load too.
      await page.goto("about:blank");
      await page.goto(address);
      await expect(joinButton(page)).toBeEnabled();
      await page.evaluate(() => document.fonts.ready);
      images.push(await page.getByRole("main").screenshot({ animations: "disabled" }));
    }
    expect(
      images[0]?.equals(images[1] ?? Buffer.alloc(0)),
      `the same pixels in ${colorScheme}`,
    ).toBe(true);
  }
});
