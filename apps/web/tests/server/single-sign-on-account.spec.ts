// The provider on /settings/account (TM-08.6, TM-08.8, TM-08.9) and in a team's list of members
// (TM-10.4) of the server build, against the real binary and a provider inside the test.
import type { Locator, Page } from "@playwright/test";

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
import {
  adaAtProvider,
  connect,
  connection,
  continueWithExample,
  mary,
  openAccountPage,
  problem,
  profile,
  saveProviderSettings,
  setUpWithProvider,
  signInAtProvider,
  test,
} from "./provider-steps";
import { expect } from "./server-fixture";
import { createTeam, joinTeam, readPeople } from "./team-steps";

const maryEmail = String(mary.email);
const newPassword = "copper kettle ".repeat(2);
const passwordSection = (page: Page) => page.getByRole("region", { name: "Password" });
const signInAgain = (page: Page) => page.getByRole("button", { name: "Sign in again at Example" });

test("TM-08.6 Connect asks for the password, and the provider signs the person in from then on", async ({
  page,
  provider,
  request,
  server,
}) => {
  await setUpWithProvider(request, provider);
  await openSignUpThroughApi(request, true);
  await signUpMemberInPage(page);
  provider.person = mary;
  await openAccountPage(page, member.email);
  await connect(page, `${member.password}x`);
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator("#provider-connection-password-error")).toBeVisible();
  await expect(dialog.getByLabel("Current password")).toBeFocused();
  expect(provider.requests).toHaveLength(0);
  await expectNoAxeViolationsInBothThemes(page, "the dialog to connect");

  await dialog.getByLabel("Current password").fill(member.password);
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("provider-connection-notice")).toHaveText(
    "Your account is connected to Example.",
  );
  await expect(page).toHaveURL(`${server.origin}/settings/account`);
  await expectNoAxeViolationsInBothThemes(page, "the account page of a connected account");

  await page.request.post("/api/auth/sign-out");
  await page.goto("/login");
  await continueWithExample(page).click();
  await expect(page).toHaveURL(`${server.origin}/`);
  // The account's own email, not the one the provider has.
  expect(await signedInUser(page)).toMatchObject({ email: member.email });
});

test("TM-08.6 an identity of another account is refused, and what was typed is still there", async ({
  page,
  provider,
  request,
}) => {
  await setUpWithProvider(request, provider, { sso_creates_accounts: true });
  await signInAtProvider(page, provider, mary);
  await signInPage(page, admin);
  await openAccountPage(page, admin.email);
  await profile(page).getByLabel("Name").fill("Ada Lovelace");
  await connect(page, admin.password);
  await expect(problem(page)).toHaveText(
    "This sign-in at Example is connected to another account here.",
  );
  await expect(profile(page).getByLabel("Name")).toHaveValue("Ada Lovelace");
  await expect(connection(page).getByRole("button", { name: "Connect Example" })).toBeVisible();
});

test("TM-08.6 Disconnect names the teams it ends and asks for the password", async ({
  page,
  provider,
  request,
}) => {
  await setUpWithProvider(request, provider, { sso_groups_claim: "groups" });
  await openSignUpThroughApi(request, true);
  await signUpMemberInPage(page);
  const teamId = await createTeam(request, "Online shop");
  const added = await request.post(`/api/teams/${teamId}/claim-values`, {
    data: { value: "designers", role: "member" },
  });
  expect(added.status()).toBe(201);
  provider.person = { ...mary, groups: ["designers"] };
  await openAccountPage(page, member.email);
  await connect(page, member.password);
  await expect(page.getByTestId("provider-connection-notice")).toHaveText(/is connected/);
  // Signing in there is what puts the person into the team.
  await page.request.post("/api/auth/sign-out");
  await signInAtProvider(page, provider, provider.person);
  await openAccountPage(page, member.email);

  await connection(page).getByRole("button", { name: "Disconnect Example" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByTestId("teams-ended")).toContainText("Online shop");
  await expectNoAxeViolationsInBothThemes(page, "the dialog to disconnect");
  await dialog.getByLabel("Current password").fill(member.password);
  await dialog.getByRole("button", { name: "Disconnect Example" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("provider-connection-notice")).toHaveText(
    "Your account is no longer connected to Example.",
  );
  await expect(page.getByRole("heading", { name: "Sign in with Example" })).toBeFocused();
  expect((await readPeople(request, teamId)).map(({ email }) => email)).toEqual([admin.email]);
});

test("TM-08.8 with passwords off a member stays connected, and an admin can disconnect", async ({
  page,
  provider,
  request,
}) => {
  await setUpWithProvider(request, provider);
  await openSignUpThroughApi(request, true);
  await signUpMemberInPage(page);
  provider.person = mary;
  await openAccountPage(page, member.email);
  await connect(page, member.password);
  await expect(page.getByTestId("provider-connection-notice")).toHaveText(/is connected/);
  await saveProviderSettings(request, { password_sign_in: false });
  await page.reload();
  await expect(connection(page)).toContainText("This is the only way you can sign in");
  await expect(connection(page).getByRole("button")).toHaveCount(0);

  await signInPage(page, admin);
  provider.person = adaAtProvider;
  await openAccountPage(page, admin.email);
  await connect(page, admin.password);
  await expect(connection(page).getByRole("button", { name: "Disconnect Example" })).toBeVisible();
});

/** A button that was off while the server answered fades back in, with too little contrast until then. */
async function waitUntilFadedIn(button: Locator): Promise<void> {
  await expect(button).toBeEnabled();
  // A fade may be called off and begin anew, so what counts is that none runs and nothing is left of it.
  await expect
    .poll(() =>
      button.evaluate(
        (element) =>
          element.getAnimations().length === 0 && getComputedStyle(element).opacity === "1",
      ),
    )
    .toBe(true);
}

test("TM-08.9 an account without a password changes its email after signing in again, with nothing typed lost", async ({
  page,
  provider,
  request,
}) => {
  await setUpWithProvider(request, provider, { sso_creates_accounts: true });
  await signInAtProvider(page, provider, mary);
  await openAccountPage(page, maryEmail);
  await expect(connection(page)).toContainText("This is the only way you can sign in");
  await profile(page).getByLabel("Name").fill("Mary S.");
  await profile(page).getByLabel("Email", { exact: true }).fill("mary.shaw@example.com");
  await expect(page.getByTestId("email-change-hint")).toContainText("Example");
  await expect(profile(page).getByLabel("Current password")).toHaveCount(0);
  const save = profile(page).getByRole("button", { name: "Save" });
  await save.click();
  await expect(signInAgain(page)).toBeVisible();
  await expect(page.getByText("To show that it is you")).toBeFocused();
  await waitUntilFadedIn(save);
  await expectNoAxeViolationsInBothThemes(page, "the profile that asks to sign in again");

  // Somebody else at the provider shows nothing about this account.
  provider.person = adaAtProvider;
  await signInAgain(page).click();
  await expect(problem(page)).toContainText("That did not show that it is you.");
  await expect(profile(page).getByLabel("Name")).toHaveValue("Mary S.");
  await save.click();
  provider.person = mary;
  await signInAgain(page).click();
  await expect(page.getByTestId("profile-saved")).toHaveText(
    "Your changes are still here. Save them now.",
  );
  expect(provider.requests.at(-1)?.get("prompt")).toBe("login");
  await expect(profile(page).getByLabel("Name")).toHaveValue("Mary S.");
  await expect(profile(page).getByLabel("Email", { exact: true })).toHaveValue(
    "mary.shaw@example.com",
  );
  await save.click();
  await expect(page.getByTestId("profile-saved")).toHaveText("Profile saved.");
  expect(await signedInUser(page)).toMatchObject({ email: "mary.shaw@example.com" });
});

test("TM-08.9 an account gets its first password after signing in again, which no storage keeps", async ({
  page,
  provider,
  request,
}) => {
  await setUpWithProvider(request, provider, { sso_creates_accounts: true });
  await signInAtProvider(page, provider, mary);
  await openAccountPage(page, maryEmail);
  await expect(passwordSection(page)).toContainText("Your account has no password.");
  await expect(passwordSection(page).getByLabel("Current password")).toHaveCount(0);
  const setPassword = passwordSection(page).getByRole("button", { name: "Set password" });
  await passwordSection(page).getByLabel("New password").fill(newPassword);
  await setPassword.click();
  await signInAgain(page).click();
  await expect(page.getByTestId("password-changed")).toHaveText(
    "Enter the new password again and save it now.",
  );
  expect(await placesKeeping(page, newPassword.trim())).toEqual([]);
  await expect(passwordSection(page).getByLabel("New password")).toHaveValue("");
  await passwordSection(page).getByLabel("New password").fill(newPassword);
  await setPassword.click();
  await expect(page.getByTestId("password-changed")).toContainText("Password set.");
  await expect(connection(page).getByRole("button", { name: "Disconnect Example" })).toBeVisible();
  await signInPage(page, { email: maryEmail, password: newPassword });
});

test("TM-08.9 an account without a password is deleted after signing in again", async ({
  page,
  provider,
  request,
  server,
}) => {
  await setUpWithProvider(request, provider, { sso_creates_accounts: true });
  await signInAtProvider(page, provider, mary);
  await openAccountPage(page, maryEmail);
  await expect(connection(page)).toBeVisible();
  await page
    .getByRole("region", { name: "Delete account" })
    .getByRole("button", { name: "Delete account" })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Password")).toHaveCount(0);
  const deleteButton = dialog.getByRole("button", { name: "Delete account" });
  await expect(deleteButton).toBeDisabled();
  await dialog.getByLabel("Type your email to confirm").fill(maryEmail);
  await deleteButton.click();
  await expect(signInAgain(page)).toBeVisible();
  await waitUntilFadedIn(deleteButton);
  await expectNoAxeViolationsInBothThemes(page, "the dialog that asks to sign in again");
  await signInAgain(page).click();

  // Back where the person was, with the email still typed out.
  await expect(dialog.getByLabel("Type your email to confirm")).toHaveValue(maryEmail);
  await deleteButton.click();
  await expect(page).toHaveURL(`${server.origin}/login`);
  expect(await signedInUser(page)).toBeNull();
});

test("TM-08.9 after signing out, the sign-in page offers to sign out of the provider too", async ({
  page,
  provider,
  request,
  server,
}) => {
  await setUpWithProvider(request, provider, { sso_creates_accounts: true });
  await signInAtProvider(page, provider, mary);
  await openAccountPage(page, maryEmail);
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(`${server.origin}/login`);
  expect(await signedInUser(page)).toBeNull();
  const signOutThere = page.getByRole("link", { name: "Sign out of Example too" });
  await expect(signOutThere).toBeVisible();
  await expectNoAxeViolationsInBothThemes(page, "the sign-in page after signing out");
  await signOutThere.click();
  await expect(page.getByRole("heading", { name: "Signed out of Example" })).toBeVisible();

  // A session from a password has nothing to end there.
  await signInPage(page, admin);
  await openAccountPage(page, admin.email);
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(continueWithExample(page)).toBeVisible();
  await expect(signOutThere).toHaveCount(0);
});

test("TM-08.6 without a provider the account page has nothing about one", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await signInPage(page, admin);
  await openAccountPage(page, admin.email);
  await expect(passwordSection(page).getByLabel("Current password")).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Sign in with/ })).toHaveCount(0);
});

test("TM-10.4 a member from the provider shows as one, and can only be made an owner", async ({
  page,
  provider,
  request,
}) => {
  await setUpWithProvider(request, provider, {
    sso_creates_accounts: true,
    sso_groups_claim: "groups",
  });
  await openSignUpThroughApi(request, true);
  const teamId = await createTeam(request, "Online shop");
  await signUpMemberInPage(page);
  await joinTeam(request, page.request, teamId, { email: member.email, role: "member" });
  const added = await request.post(`/api/teams/${teamId}/claim-values`, {
    data: { value: "designers", role: "member" },
  });
  expect(added.status()).toBe(201);
  await page.request.post("/api/auth/sign-out");
  await signInAtProvider(page, provider, { ...mary, groups: ["designers"] });

  await page.goto(`/settings/teams/${teamId}`);
  const row = (name: string) =>
    page.getByRole("region", { name: "Members" }).getByRole("listitem").filter({ hasText: name });
  await expect(row("Mary Shaw")).toContainText("From the sign-in provider");
  await expect(row(member.name)).not.toContainText("From the sign-in provider");

  await signInPage(page, admin);
  await page.goto(`/settings/teams/${teamId}`);
  await expect(page.getByTestId("from-provider-hint")).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove Mary Shaw" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: `Remove ${member.name}` })).toBeVisible();
  await expectNoAxeViolationsInBothThemes(page, "a team with a member from the provider");
  await page.getByRole("button", { name: "Role of Mary Shaw: Member" }).click();
  await expect(page.getByRole("menuitemradio")).toHaveText(["Member", "Owner"]);
  await page.getByRole("menuitemradio", { name: "Owner" }).click();
  await expect(page.getByTestId("team-notice")).toHaveText("Mary Shaw has the role Owner now.");
  await expect(row("Mary Shaw")).not.toContainText("From the sign-in provider");
  await expect(page.getByRole("button", { name: "Remove Mary Shaw" })).toBeVisible();
});
