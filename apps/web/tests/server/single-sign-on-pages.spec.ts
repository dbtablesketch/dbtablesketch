// Signing in at a provider on /login and /invite (TM-08.2 to TM-08.5, TM-08.7, TM-08.8) of the server
// build, against the real binary and a provider inside the test.
import { expectNoAxeViolationsInBothThemes } from "../e2e/shared-view-pages";
import {
  admin,
  member,
  openSignUpThroughApi,
  placesKeeping,
  setUpThroughApi,
  signedInUser,
  signUpMemberInPage,
} from "./account-steps";
import {
  continueWithExample,
  mary,
  problem,
  saveProviderSettings,
  setUpWithProvider,
  signInAtProvider,
  test,
} from "./provider-steps";
import { expect } from "./server-fixture";
import { inviteThroughApi, recordAddresses, teamEmails } from "./team-invitation-steps";

test("TM-08.2 Continue with Example signs in and opens the page asked for", async ({
  page,
  provider,
  request,
  server,
}) => {
  await setUpWithProvider(request, provider, { sso_creates_accounts: true });
  provider.person = mary;
  await page.goto("/d/some-id");
  await expect(page).toHaveURL(`${server.origin}/login?next=%2Fd%2Fsome-id`);
  await expect(page.getByLabel("Email")).toBeFocused();
  await expectNoAxeViolationsInBothThemes(page, "the sign-in page with a provider");
  await continueWithExample(page).click();
  await expect(page).toHaveURL(`${server.origin}/d/some-id`);
  expect(await signedInUser(page)).toMatchObject({ email: mary.email, role: "member" });
});

test("TM-08.2 a next that names another site opens the start page after the provider", async ({
  page,
  provider,
  request,
  server,
}) => {
  await setUpWithProvider(request, provider, { sso_creates_accounts: true });
  provider.person = mary;
  await page.goto(`/login?next=${encodeURIComponent("https://example.com")}`);
  await continueWithExample(page).click();
  await expect(page).toHaveURL(`${server.origin}/`);
  expect(await signedInUser(page)).toMatchObject({ email: mary.email });
});

test("TM-08.2 without a provider the sign-in page has no button, and the way there is not found", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await page.goto("/login");
  await expect(page.getByLabel("Email")).toBeFocused();
  await expect(continueWithExample(page)).toHaveCount(0);
  await expect(page.getByText(/^Continue with/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Sign in as admin" })).toHaveCount(0);
  expect((await request.get("/api/auth/oidc/start")).status()).toBe(404);
});

test("TM-08.3 a sign-in the provider refused says so, and the next try opens the page asked for", async ({
  page,
  provider,
  request,
  server,
}) => {
  await setUpWithProvider(request, provider, { sso_creates_accounts: true });
  await page.goto("/login?next=/d/some-id");
  await continueWithExample(page).click();
  await expect(problem(page)).toHaveText("Signing in at Example did not work. Try again.");
  expect(await signedInUser(page)).toBeNull();
  provider.person = mary;
  await continueWithExample(page).click();
  await expect(page).toHaveURL(`${server.origin}/d/some-id`);
});

test("TM-08.3 a code nobody knows puts nothing on the sign-in page", async ({
  page,
  provider,
  request,
}) => {
  await setUpWithProvider(request, provider);
  await page.goto("/login?error=Call+this+number");
  await expect(continueWithExample(page)).toBeVisible();
  await expect(problem(page)).toHaveCount(0);
  await expect(page.getByRole("main")).not.toContainText("Call this number");
});

test("TM-08.4 a sign-in without an account says how to connect one, and signs nobody in", async ({
  page,
  provider,
  request,
}) => {
  await setUpWithProvider(request, provider);
  // The email of an account changes nothing.
  provider.person = { ...mary, email: admin.email };
  await page.goto("/login");
  await continueWithExample(page).click();
  await expect(problem(page)).toHaveText(
    "This sign-in has no account here. If you have one, sign in with your password and connect Example in your account settings.",
  );
  expect(await signedInUser(page)).toBeNull();
  await expectNoAxeViolationsInBothThemes(page, "the sign-in page with a refusal");

  // The next try with a password takes the sentence away.
  await page.getByLabel("Email").fill(admin.email);
  await page.getByLabel("Password").fill(`${admin.password}x`);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(problem(page)).toHaveText("Email or password is incorrect.");
});

test("TM-08.7 a suspended person learns why the provider does not get them in", async ({
  page,
  provider,
  request,
}) => {
  await setUpWithProvider(request, provider, { sso_creates_accounts: true });
  await signInAtProvider(page, provider, mary);
  const listed = await request.get(`/api/instance/users?search=${encodeURIComponent("mary@")}`);
  const { users } = (await listed.json()) as { users: { id: string }[] };
  const suspended = await request.put(`/api/instance/users/${users[0]?.id}/suspension`);
  expect(suspended.ok()).toBe(true);
  await page.goto("/login");
  await continueWithExample(page).click();
  await expect(problem(page)).toHaveText(
    "This account is suspended. Ask the admin of this server.",
  );
  expect(await signedInUser(page)).toBeNull();
});

test("TM-08.8 with passwords off the form is behind Sign in as admin, for the admins", async ({
  page,
  provider,
  request,
  server,
}) => {
  await setUpWithProvider(request, provider);
  await openSignUpThroughApi(request, true);
  await signUpMemberInPage(page);
  expect((await page.request.post("/api/auth/sign-out")).ok()).toBe(true);
  await saveProviderSettings(request, { password_sign_in: false });

  await page.goto("/login");
  await expect(continueWithExample(page)).toBeVisible();
  await expect(page.getByLabel("Password")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Create an account" })).toHaveCount(0);
  await expectNoAxeViolationsInBothThemes(page, "the sign-in page with passwords off");
  await page.getByRole("button", { name: "Sign in as admin" }).press("Enter");
  await expect(page.getByLabel("Email")).toBeFocused();

  await page.getByLabel("Email").fill(member.email);
  await page.getByLabel("Password").fill(member.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(problem(page)).toHaveText("Email or password is incorrect.");
  await page.getByLabel("Email").fill(admin.email);
  await page.getByLabel("Password").fill(admin.password);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`${server.origin}/`);
  expect(await signedInUser(page)).toMatchObject({ email: admin.email });
});

test.describe("with a provider that does not work and passwords off", () => {
  test.use({
    serverSettings: {
      DBTABLESKETCH_SSO_ISSUER: "https://login.example.com",
      DBTABLESKETCH_SSO_PASSWORD_SIGN_IN: "false",
    },
  });

  test("TM-08.8 an admin still finds the form, to mend it", async ({ page, request, server }) => {
    await setUpThroughApi(request);
    await page.goto("/login");
    await expect(page.getByTestId("provider-not-working")).toContainText("does not work");
    await expect(continueWithExample(page)).toHaveCount(0);
    await page.getByRole("button", { name: "Sign in as admin" }).click();
    await page.getByLabel("Email").fill(admin.email);
    await page.getByLabel("Password").fill(admin.password);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`${server.origin}/`);
  });
});

test("TM-08.5 an invitation makes the account at the provider and opens the team, with its token in no address", async ({
  page,
  provider,
  request,
  server,
}) => {
  await setUpWithProvider(request, provider);
  const { teamId, link, token } = await inviteThroughApi(request, String(mary.email));
  const addresses = recordAddresses(page);
  provider.person = mary;
  await page.goto(link);
  await expect(continueWithExample(page)).toBeVisible();
  await expectNoAxeViolationsInBothThemes(page, "the invitation with a provider");
  await continueWithExample(page).click();
  await expect(page).toHaveURL(`${server.origin}/?team=${teamId}`);
  expect(await signedInUser(page)).toMatchObject({ email: mary.email });
  expect(await teamEmails(request, teamId)).toEqual([admin.email, String(mary.email)].sort());
  expect(addresses.filter((address) => address.includes(token))).toEqual([]);
});

test("TM-08.5 somebody with an account comes back from the provider to the invitation and joins", async ({
  page,
  provider,
  request,
  server,
}) => {
  await setUpWithProvider(request, provider, { sso_creates_accounts: true });
  await signInAtProvider(page, provider, mary);
  expect((await page.request.post("/api/auth/sign-out")).ok()).toBe(true);
  const { teamId, link, token } = await inviteThroughApi(request, String(mary.email));
  await page.goto(link);
  await continueWithExample(page).click();
  await expect(page).toHaveURL(`${server.origin}/invite`);
  await expect(page.getByText(`You are signed in as ${mary.email}.`)).toBeVisible();
  await page.getByRole("button", { name: "Join", exact: true }).click();
  await expect(page).toHaveURL(`${server.origin}/?team=${teamId}`);
  expect(await placesKeeping(page, token)).toEqual([]);
});

test("TM-08.5 an invitation for another email makes no account, and the page says why", async ({
  page,
  provider,
  request,
}) => {
  await setUpWithProvider(request, provider);
  const { teamId, link } = await inviteThroughApi(request, "somebody.else@example.com");
  provider.person = mary;
  await page.goto(link);
  await continueWithExample(page).click();
  await expect(problem(page)).toHaveText(
    "The invitation is for another email than the one you have at Example.",
  );
  expect(new URL(page.url()).searchParams.get("next")).toBe("/invite");
  expect(await signedInUser(page)).toBeNull();
  expect(await teamEmails(request, teamId)).toEqual([admin.email]);
});

test("TM-08.8 with passwords off an invitation offers only the provider", async ({
  page,
  provider,
  request,
  server,
}) => {
  await setUpWithProvider(request, provider, { password_sign_in: false });
  const invited = await request.post("/api/instance/invitations", { data: { email: mary.email } });
  expect(invited.status()).toBe(201);
  const { link } = (await invited.json()) as { link: string };
  provider.person = mary;
  await page.goto(link);
  await expect(
    page.getByText("Continue with Example, where you have the invited email."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Create account" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Sign in", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Continue with Example" }).press("Enter");
  await expect(page).toHaveURL(`${server.origin}/`);
  expect(await signedInUser(page)).toMatchObject({ email: mary.email });
});
