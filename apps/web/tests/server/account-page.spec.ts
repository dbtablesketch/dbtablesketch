// The account page (/settings/account, AC-01.5, AC-01.6 and AC-01.8) of the server build against
// the real binary. Each test starts its own fresh server (server-fixture.ts) and sets it up
// through the API with `request`, whose cookies are the admin's own, so `request` also stands for
// a second browser of the admin; the page signs in with its own context.
import type { APIRequestContext, Page } from "@playwright/test";

import { AxeBuilder } from "../e2e/axe-builder";
import { initials } from "../../src/lib/features/presence/initials";
import { admin, openSignUpThroughApi, setUpThroughApi } from "./account-steps";
import { waitUntilStill } from "./api-token-steps";
import { expect, test } from "./server-fixture";

/** The member a test signs up; passwords are built at run time (decision D8). */
const member = {
  name: "Bea Member",
  email: "bea@example.com",
  password: "battery staple ".repeat(2),
};
const wrongPassword = "wrong horse ".repeat(2);
const newPassword = "purple lantern ".repeat(2);

/** Signs the page's own browser context in as the admin, so its cookie is the browser's. */
async function signInPageAsAdmin(page: Page) {
  const answer = await page.request.post("/api/auth/sign-in", {
    data: { email: admin.email, password: admin.password },
  });
  expect(answer.status()).toBe(200);
}

/** Opens sign-up and signs the member up with the page's own context, which signs them in. */
async function signUpMemberInPage(page: Page, request: APIRequestContext) {
  await openSignUpThroughApi(request, true);
  const answer = await page.request.post("/api/auth/sign-up", { data: member });
  expect(answer.status()).toBe(201);
}

/** Opens /settings/account and waits until the profile shows the user's email. */
async function openAccountPage(page: Page, email: string) {
  await page.goto("/settings/account");
  await expect(profileSection(page).getByLabel("Email", { exact: true })).toHaveValue(email);
}

function profileSection(page: Page) {
  return page.getByRole("region", { name: "Profile" });
}

function passwordSection(page: Page) {
  return page.getByRole("region", { name: "Password" });
}

function sessionSection(page: Page) {
  return page.getByRole("region", { name: "Session" });
}

/** Saves the profile form and waits for the server's answer to `PATCH /api/account`. */
async function saveProfile(page: Page): Promise<number> {
  const saveAnswer = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/account") && response.request().method() === "PATCH",
  );
  await profileSection(page).getByRole("button", { name: "Save" }).click();
  return (await saveAnswer).status();
}

/** The email the server has stored for the page's signed-in user. */
async function storedEmail(page: Page): Promise<string> {
  const answer = await page.request.get("/api/account");
  expect(answer.status()).toBe(200);
  return ((await answer.json()) as { user: { email: string } }).user.email;
}

test("AC-01.5 the account page changes the name and shows it after a reload", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await signInPageAsAdmin(page);
  await openAccountPage(page, admin.email);
  const nameInput = profileSection(page).getByLabel("Name", { exact: true });
  await expect(nameInput).toHaveValue(admin.name);
  // Only a new email asks for the current password.
  await expect(profileSection(page).getByLabel("Current password")).toHaveCount(0);

  await nameInput.fill("Ada Lovelace");
  expect(await saveProfile(page)).toBe(200);
  await expect(page.getByTestId("profile-saved")).toHaveText("Profile saved.");

  await page.reload();
  await expect(profileSection(page).getByLabel("Name", { exact: true })).toHaveValue(
    "Ada Lovelace",
  );
});

test("AC-01.5 the account page changes the email with the right password and shows it after a reload", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await signInPageAsAdmin(page);
  await openAccountPage(page, admin.email);

  await profileSection(page).getByLabel("Email", { exact: true }).fill("ada@example.org");
  await profileSection(page).getByLabel("Current password").fill(admin.password);
  expect(await saveProfile(page)).toBe(200);
  await expect(page.getByTestId("profile-saved")).toHaveText("Profile saved.");
  await expect(profileSection(page).getByLabel("Current password")).toHaveCount(0);

  await page.reload();
  await expect(profileSection(page).getByLabel("Email", { exact: true })).toHaveValue(
    "ada@example.org",
  );
  expect(await storedEmail(page)).toBe("ada@example.org");
});

test("AC-01.5 a wrong current password shows under the field and changes nothing", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await signInPageAsAdmin(page);
  await openAccountPage(page, admin.email);

  await profileSection(page).getByLabel("Email", { exact: true }).fill("ada@example.org");
  await profileSection(page).getByLabel("Current password").fill(wrongPassword);
  expect(await saveProfile(page)).toBe(422);
  await expect(
    profileSection(page).locator('[data-field-error="profile-current-password"]'),
  ).toHaveText("Your current password is missing or wrong.");
  await expect(profileSection(page).getByLabel("Current password")).toBeFocused();
  expect(await storedEmail(page)).toBe(admin.email);

  await page.reload();
  await expect(profileSection(page).getByLabel("Email", { exact: true })).toHaveValue(admin.email);
});

test("AC-01.5 another account's email shows email_taken under the email", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await signUpMemberInPage(page, request);
  await openAccountPage(page, member.email);

  await profileSection(page).getByLabel("Email", { exact: true }).fill(admin.email);
  await profileSection(page).getByLabel("Current password").fill(member.password);
  expect(await saveProfile(page)).toBe(409);
  await expect(profileSection(page).locator('[data-field-error="email"]')).toHaveText(
    "An account with this email already exists.",
  );
  expect(await storedEmail(page)).toBe(member.email);
});

test("AC-01.6 changing the password keeps this session and signs another browser out", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await signInPageAsAdmin(page);
  await openAccountPage(page, admin.email);

  await passwordSection(page).getByLabel("Current password").fill(admin.password);
  await passwordSection(page).getByLabel("New password").fill(newPassword);
  const changeAnswer = page.waitForResponse("**/api/account/password");
  await passwordSection(page).getByRole("button", { name: "Change password" }).click();
  expect((await changeAnswer).status()).toBe(204);
  await expect(page.getByTestId("password-changed")).toContainText("Password changed.");

  // The admin's other browser (`request`) is signed out; this page stays signed in.
  expect((await request.get("/api/auth/session")).status()).toBe(401);
  expect((await page.request.get("/api/auth/session")).status()).toBe(200);
});

test("AC-01.8 Sign out ends on /login and the settings then ask to sign in", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);
  await signInPageAsAdmin(page);
  await openAccountPage(page, admin.email);

  await sessionSection(page).getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(`${server.origin}/login`);
  expect((await page.request.get("/api/auth/session")).status()).toBe(401);
  // Only this browser signed out: the admin's other one still has its session.
  expect((await request.get("/api/auth/session")).status()).toBe(200);

  await page.goto("/settings/account");
  await expect(page).toHaveURL(`${server.origin}/login?next=%2Fsettings%2Faccount`);
});

for (const [pageName, address] of [
  ["dashboard", "/"],
  ["settings", "/settings/teams"],
] as const) {
  test(`AC-01.9 the avatar in the top right corner of the ${pageName} leads to the profile and signs out, on a phone too`, async ({
    page,
    request,
    server,
  }) => {
    await setUpThroughApi(request);
    await signInPageAsAdmin(page);
    await page.goto(address);
    const avatar = page
      .getByRole("banner")
      .getByRole("button", { name: "Your account", exact: true });
    // A screen reader hears the name alone, and the initials are what shows.
    await expect(avatar.locator("[aria-hidden=true]")).toHaveText(initials(admin.name));
    for (const width of [1280, 360]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(avatar).toBeInViewport({ ratio: 1 });
      const box = (await avatar.boundingBox())!;
      expect(width - (box.x + box.width)).toBeLessThanOrEqual(24);
      expect(box.y + box.height).toBeLessThanOrEqual(56);
      const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(pageWidth).toBeLessThanOrEqual(width);
    }

    // By keyboard, with the person's name and email in the menu.
    const menu = page.getByRole("menu");
    await avatar.press("Enter");
    await expect(menu).toContainText(admin.name);
    await expect(menu).toContainText(admin.email);
    const { violations } = await new AxeBuilder({ page }).include("[role=menu]").analyze();
    expect(violations).toEqual([]);
    await menu.getByRole("menuitem", { name: "Profile settings" }).press("Enter");
    await expect(page).toHaveURL(`${server.origin}/settings/account`);
    await page.goto(address);

    // A server that does not answer leaves the person signed in, and says so.
    const signOut = menu.getByRole("menuitem", { name: "Sign out", exact: true });
    await page.route("**/api/auth/sign-out", (route) => route.abort());
    await avatar.click();
    await signOut.click();
    await expect(page.getByText("You are still signed in.")).toBeVisible();
    await page.unroute("**/api/auth/sign-out");

    await avatar.click();
    await signOut.click();
    await expect(page).toHaveURL(`${server.origin}/login`);
    expect((await page.request.get("/api/auth/session")).status()).toBe(401);
    // Only this browser signed out.
    expect((await request.get("/api/auth/session")).status()).toBe(200);
  });
}

test("AC-01.8 Sign out everywhere asks first, then ends every session on /login", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);
  await signInPageAsAdmin(page);
  await openAccountPage(page, admin.email);

  await sessionSection(page).getByRole("button", { name: "Sign out everywhere" }).click();
  const dialog = page.getByRole("dialog", { name: "Sign out on every device and browser?" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  expect((await page.request.get("/api/auth/session")).status()).toBe(200);

  await sessionSection(page).getByRole("button", { name: "Sign out everywhere" }).click();
  await dialog.getByRole("button", { name: "Sign out everywhere" }).click();
  await expect(page).toHaveURL(`${server.origin}/login`);
  expect((await page.request.get("/api/auth/session")).status()).toBe(401);
  expect((await request.get("/api/auth/session")).status()).toBe(401);
});

test("AC-01.5 the account page passes axe", async ({ page, request }) => {
  await setUpThroughApi(request);
  await signInPageAsAdmin(page);
  await openAccountPage(page, admin.email);
  await profileSection(page).getByLabel("Email", { exact: true }).fill("ada@example.org");
  await expect(profileSection(page).getByLabel("Current password")).toBeVisible();
  // Save fades in once something is typed.
  await waitUntilStill(page);

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
});
