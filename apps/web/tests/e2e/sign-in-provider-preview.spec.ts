// Signing in at a provider in the design preview: the sign-in page (TM-08.2, TM-08.8), the account page
// (TM-08.6, TM-08.9), the invitation (TM-08.5) and a team's members (TM-10.4). The server build runs the
// same pages in tests/server/single-sign-on-pages.spec.ts and single-sign-on-account.spec.ts.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";
import { expectNoSidewaysScrolling } from "./team-groups-pages";

const previewAddress = `${basePath}/design-preview`;

/** Each state's address and a text only it has. */
const states = [
  { path: "sign-in/provider", text: "Continue with Example" },
  { path: "sign-in/refused", text: "This sign-in has no account here." },
  { path: "sign-in/passwords-off", text: "Sign in as admin" },
  { path: "sign-in/provider-not-working", text: "does not work at the moment" },
  { path: "sign-in/signed-out", text: "Sign out of Example too" },
  { path: "sign-in/account", text: "Connect Example" },
  { path: "sign-in/account-connected", text: "Disconnect Example" },
  { path: "sign-in/account-no-password", text: "Your account has no password." },
  { path: "sign-in/account-refused", text: "is connected to another account here" },
  { path: "invitation/provider", text: "Continue with Example" },
  { path: "invitation/provider-passwords-off", text: "where you have the invited email" },
  { path: "teams/provider", text: "From the sign-in provider" },
];

for (const { path, text } of states) {
  test(`TM-08.2 TM-08.6 the preview's ${path} fits a phone, and axe finds nothing on it`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 700 });
    await page.goto(`${previewAddress}/${path}`);
    await expect(page.getByRole("main")).toContainText(text);
    await expectNoSidewaysScrolling(page);
    await expectNoAxeViolationsInBothThemes(page, `the preview's ${path}`);
  });
}

test("TM-08.6 the preview's Disconnect names the teams, by keyboard on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await page.goto(`${previewAddress}/sign-in/account-connected`);
  const disconnect = page.getByRole("button", { name: "Disconnect Example" });
  await disconnect.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByTestId("teams-ended")).toContainText("Online shop, Support tools");
  await expectNoSidewaysScrolling(page);
  await expectNoAxeViolationsInBothThemes(page, "the dialog to disconnect");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(disconnect).toBeFocused();
  await page.keyboard.press("Enter");
  await dialog.getByLabel("Current password").fill("sample ".repeat(3));
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Connect Example" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sign in with Example" })).toBeFocused();
});

test("TM-08.9 the preview leads through signing in again and keeps what was typed", async ({
  page,
}) => {
  await page.goto(`${previewAddress}/sign-in/account-no-password`);
  const profile = page.getByRole("region", { name: "Profile" });
  await expect(page.getByRole("button", { name: "Set password" })).toBeVisible();
  await profile.getByLabel("Email", { exact: true }).fill("beatrice@example.com");
  await profile.getByRole("button", { name: "Save" }).click();
  await page.getByRole("button", { name: "Sign in again at Example" }).click();
  await expect(page).toHaveURL(/\/account-signed-in-again$/);
  await expect(profile.getByLabel("Email", { exact: true })).toHaveValue("beatrice@example.com");
  await expect(page.getByTestId("profile-saved")).toHaveText(
    "Your changes are still here. Save them now.",
  );
  await profile.getByRole("button", { name: "Save" }).click();
  await expect(page.getByTestId("profile-saved")).toHaveText("Profile saved.");
});
