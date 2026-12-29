// One's own API tokens at /settings/tokens (AP-01.8, AP-10.8), against the real binary. No assertion
// prints a token.
import type { Page } from "@playwright/test";

import { expectNoSidewaysScroll } from "../e2e/invitation-mails-pages";
import { expectNoAxeViolationsInBothThemes } from "../e2e/shared-view-pages";
import {
  admin,
  member,
  openSignUpThroughApi,
  placesKeeping,
  setUpThroughApi,
  signInPage,
  signUpMemberInPage,
} from "./account-steps";
import { recordRequests } from "./mail-steps";
import {
  adaAtProvider,
  mary,
  setUpWithProvider,
  signInAtProvider,
  test as providerTest,
} from "./provider-steps";
import { expect, test } from "./server-fixture";
import { createTeam, joinTeam } from "./team-steps";

const dialog = (page: Page) => page.getByRole("dialog");
const newToken = (page: Page) => page.getByRole("button", { name: "New token" });
const tokenRow = (page: Page, name: string) =>
  page.getByRole("list", { name: "API tokens" }).getByRole("listitem").filter({ hasText: name });
const issuedToken = (page: Page) => dialog(page).getByLabel("Token", { exact: true });

/** What `/v1/diagrams` answers a program with this token; the cookie of the page is not sent. */
async function statusForProgram(origin: string, tokenText: string): Promise<number> {
  const answer = await fetch(`${origin}/v1/diagrams`, {
    headers: { Authorization: `Bearer ${tokenText}` },
  });
  return answer.status;
}

/** Makes a token in the open page, whose dialog then shows it. */
async function makeToken(page: Page, name: string, password: string): Promise<string> {
  await newToken(page).click();
  await dialog(page).getByLabel("Name").fill(name);
  await dialog(page).getByLabel("Your password").fill(password);
  await dialog(page).getByRole("button", { name: "Make token" }).click();
  await expect(issuedToken(page)).toBeVisible();
  return issuedToken(page).inputValue();
}

/** Waits until nothing fades any more, which has too little contrast until then. */
async function waitUntilStill(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(() =>
        document.getAnimations().every((animation) => animation.playState === "finished"),
      ),
    )
    .toBe(true);
}

test("AP-01.8 a token for a team is made and revoked by keyboard, and is nowhere after a reload", async ({
  page,
  context,
  request,
  server,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);
  await signUpMemberInPage(page);
  const teamId = await createTeam(request, "Online shop");
  await joinTeam(request, page.request, teamId, { email: member.email, role: "member" });
  const addresses = recordRequests(page);

  await page.goto("/settings/account");
  await page
    .getByRole("navigation", { name: "Settings sections" })
    .getByRole("link", { name: "API tokens" })
    .press("Enter");
  await expect(page).toHaveURL(`${server.origin}/settings/tokens`);
  await expect(page.getByText("You have no tokens yet.")).toBeVisible();

  await newToken(page).press("Enter");
  await expect(dialog(page).getByRole("radio", { name: "Read", exact: true })).toBeChecked();
  await expect(dialog(page).getByLabel("Works for").locator("option:checked")).toHaveText(
    "90 days",
  );
  await dialog(page).getByLabel("Name").focus();
  await page.keyboard.type("Nightly report");
  await dialog(page).getByLabel("Place").selectOption({ label: "Online shop" });
  await dialog(page).getByLabel("Your password").focus();
  await page.keyboard.type(`${member.password}x`);
  await page.keyboard.press("Enter");
  await expect(dialog(page).locator("#new-token-password-error")).toBeVisible();
  await expect(dialog(page).getByLabel("Your password")).toBeFocused();
  await expect(dialog(page).getByLabel("Name")).toHaveValue("Nightly report");
  await waitUntilStill(page);
  await expectNoAxeViolationsInBothThemes(page, "the dialog for a new token");

  await dialog(page).getByLabel("Your password").fill(member.password);
  await page.keyboard.press("Enter");
  await expect(dialog(page).getByRole("button", { name: "Copy" })).toBeFocused();
  const tokenText = await issuedToken(page).inputValue();
  expect(/^dbts_pat_[0-9a-f]{64}$/.test(tokenText)).toBe(true);
  await page.keyboard.press("Enter");
  await expect(dialog(page).getByRole("status")).toHaveText("Token copied.");
  const copiedText = await page.evaluate(() => navigator.clipboard.readText());
  expect(copiedText === tokenText).toBe(true);
  await waitUntilStill(page);
  await expectNoAxeViolationsInBothThemes(page, "the dialog with the token");
  // A click beside the dialog does not lose it.
  await page.mouse.click(5, 5);
  await expect(issuedToken(page)).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  await expect(newToken(page)).toBeFocused();
  const row = tokenRow(page, "Nightly report");
  await expect(row).toContainText("Online shop");
  await expect(row).toContainText("Read");
  await expect(row).toContainText(`Ends in ${tokenText.slice(-4)}`);
  await expect(row).toContainText("Expires ");
  await expect(row).toContainText("Never used");

  await page.reload();
  await expect(row).toBeVisible();
  expect((await page.content()).includes(tokenText)).toBe(false);
  expect(await placesKeeping(page, tokenText)).toEqual([]);
  expect(addresses.some((address) => address.includes(tokenText))).toBe(false);

  expect(await statusForProgram(server.origin, tokenText)).toBe(200);
  // The last use is stored behind the answer.
  await expect(async () => {
    await page.reload();
    await expect(row).toContainText("Last used ", { timeout: 1000 });
  }).toPass();
  await expectNoAxeViolationsInBothThemes(page, "/settings/tokens");
  await page.setViewportSize({ width: 320, height: 700 });
  await expectNoSidewaysScroll(page);

  const revoke = page.getByRole("button", { name: "Revoke Nightly report" });
  await revoke.press("Enter");
  await expect(dialog(page)).toContainText("stops working at once");
  await waitUntilStill(page);
  await expectNoAxeViolationsInBothThemes(page, "the question before revoking");
  await page.keyboard.press("Escape");
  await expect(revoke).toBeFocused();
  expect(await statusForProgram(server.origin, tokenText)).toBe(200);

  await revoke.press("Enter");
  await dialog(page).getByRole("button", { name: "Revoke" }).press("Enter");
  await expect(page.getByTestId("token-revoked")).toHaveText("Nightly report is revoked.");
  await expect(row).toHaveCount(0);
  await expect(newToken(page)).toBeFocused();
  expect(await statusForProgram(server.origin, tokenText)).toBe(401);
});

test("AP-01.8 a token without a name is refused at its field, and Cancel forgets what was typed", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await signInPage(page, admin);
  await page.goto("/settings/tokens");
  await newToken(page).click();
  await dialog(page).getByLabel("Your password").fill(admin.password);
  await dialog(page).getByRole("button", { name: "Make token" }).click();
  await expect(dialog(page).locator("#new-token-name-error")).toBeVisible();
  await expect(dialog(page).getByLabel("Name")).toBeFocused();

  await dialog(page).getByRole("button", { name: "Cancel" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await newToken(page).click();
  await expect(dialog(page).getByLabel("Your password")).toHaveValue("");
});

test("AP-01.8 an expired token is marked, and revoking it says that nothing uses it any more", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await signInPage(page, admin);
  await page.goto("/settings/tokens");
  await makeToken(page, "Old laptop", admin.password);
  await page.clock.setFixedTime(Date.now() + 91 * 24 * 60 * 60 * 1000);
  await page.reload();
  await expect(tokenRow(page, "Old laptop")).toContainText("Expired");
  await page.getByRole("button", { name: "Revoke Old laptop" }).click();
  await expect(dialog(page)).toContainText("has expired and opens nothing any more");
});

test("AP-10.8 the page says that the admin turned the API off, and the tokens stay", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);
  await signUpMemberInPage(page);
  await page.goto("/settings/tokens");
  const tokenText = await makeToken(page, "Report", member.password);
  const closed = page.getByText("The admin of this instance has turned the API off.");
  await expect(closed).toHaveCount(0);

  for (const isOpen of [false, true]) {
    const saved = await request.put("/api/instance/settings", { data: { api_open: isOpen } });
    expect(saved.status()).toBe(200);
    await page.reload();
    await expect(tokenRow(page, "Report")).toBeVisible();
    await expect(closed).toHaveCount(isOpen ? 0 : 1);
    expect(await statusForProgram(server.origin, tokenText)).toBe(isOpen ? 200 : 403);
    await expectNoAxeViolationsInBothThemes(page, "/settings/tokens with the API on or off");
  }
});

providerTest(
  "AP-01.8 an account without a password signs in again, and what was typed is still there",
  async ({ page, provider, request }) => {
    await setUpWithProvider(request, provider, { sso_creates_accounts: true });
    await signInAtProvider(page, provider, mary);
    await page.goto("/settings/tokens");
    await newToken(page).click();
    await expect(dialog(page).getByLabel("Your password")).toHaveCount(0);
    await dialog(page).getByLabel("Name").fill("Backup script");
    await dialog(page).getByLabel("Works for").selectOption({ label: "1 year" });
    const make = dialog(page).getByRole("button", { name: "Make token" });
    const signInAgain = dialog(page).getByRole("button", { name: "Sign in again at Example" });
    await make.click();
    await expect(signInAgain).toBeVisible();

    // Somebody else at the provider shows nothing about this account.
    provider.person = adaAtProvider;
    await signInAgain.click();
    await expect(dialog(page).getByTestId("form-problem")).toContainText(
      "That did not show that it is you.",
    );
    await expect(dialog(page).getByLabel("Name")).toHaveValue("Backup script");
    await make.click();
    provider.person = mary;
    await signInAgain.click();
    await expect(dialog(page).getByTestId("token-draft-kept")).toBeVisible();
    await expect(dialog(page).getByLabel("Name")).toHaveValue("Backup script");
    await expect(dialog(page).getByLabel("Works for").locator("option:checked")).toHaveText(
      "1 year",
    );
    await make.click();
    await expect(issuedToken(page)).toBeVisible();
    await dialog(page).getByRole("button", { name: "Done" }).click();
    await expect(tokenRow(page, "Backup script")).toContainText("Personal");
  },
);
