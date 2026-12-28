// Single sign-on in the design preview: its section in the instance settings (TM-08.1, TM-08.8) and
// Members from the provider on a team's page (TM-10.1, TM-10.6). The server build runs the same sections
// against the real server in tests/server/settings-single-sign-on.spec.ts.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";
import { expectNoSidewaysScrolling } from "./team-groups-pages";

const sectionAddress = `${basePath}/design-preview/single-sign-on`;
const teamAddress = `${basePath}/design-preview/teams`;

/** Each state's address and a text only it has. */
const states = [
  { name: "off", text: "Set a provider and save before you turn this off." },
  { name: "no-public-url", text: "Set DBTABLESKETCH_PUBLIC_URL on the server" },
  { name: "on", text: "A client secret is saved." },
  { name: "environment", text: "Set by the environment." },
  { name: "unreachable", text: "The server found no provider it can use at this address." },
  { name: "secret-again", text: "the client secret must be entered again" },
  { name: "passwords-off", text: "only the admins of this server can sign in with a password" },
];

const section = (page: Page) => page.getByRole("region", { name: "Single sign-on" });
const providerMembers = (page: Page) => page.getByRole("region", { name: "Members from Example" });

for (const { name, text } of states) {
  test(`TM-08.1 the preview's Single sign-on section ${name} fits a phone, and axe finds nothing on it`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 700 });
    await page.goto(`${sectionAddress}/${name}`);
    await expect(section(page)).toContainText(text);
    await expectNoSidewaysScrolling(page);
    await expectNoAxeViolationsInBothThemes(page, `the Single sign-on section ${name}`);
  });
}

test("TM-08.8 the preview asks before passwords are turned off, by keyboard on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await page.goto(`${sectionAddress}/on`);
  const passwordSwitch = page.getByRole("switch", { name: "Sign in with a password" });
  const saveButton = page.getByRole("button", { name: "Save single sign-on" });
  await passwordSwitch.press("Space");
  await expect(passwordSwitch).not.toBeChecked();
  await saveButton.press("Enter");

  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("3 people have not connected their account to Example yet.");
  await expect(dialog).toContainText("You are not locked out");
  await expectNoSidewaysScrolling(page);
  await expectNoAxeViolationsInBothThemes(page, "the question about passwords");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(saveButton).toBeFocused();
  await expect(passwordSwitch).not.toBeChecked();

  await page.keyboard.press("Enter");
  await dialog.getByRole("button", { name: "Turn off passwords" }).press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("single-sign-on-saved")).toHaveText(
    "Single sign-on settings saved.",
  );
  await expect(page.getByRole("heading", { name: "Single sign-on" })).toBeFocused();
});

test("TM-10.1 the preview says that members stay before the claim is taken away", async ({
  page,
}) => {
  await page.goto(`${sectionAddress}/on`);
  await page.getByLabel("Claim with the groups").fill("");
  await expect(page.getByTestId("single-sign-on-warnings")).toContainText(
    "Members the provider put into teams stay in them",
  );
  await expectNoAxeViolationsInBothThemes(page, "the section with a warning");
});

for (const { name, text } of [
  { name: "provider", text: "/staff/leads" },
  { name: "provider-empty", text: "No value yet, so nobody joins the team this way." },
]) {
  test(`TM-10.1 the preview's team page ${name} fits a phone, and axe finds nothing on it`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 700 });
    await page.goto(`${teamAddress}/${name}`);
    await expect(providerMembers(page)).toContainText(text);
    await expectNoSidewaysScrolling(page);
    await expectNoAxeViolationsInBothThemes(page, `the team page ${name}`);
  });
}

test("TM-10.1 TM-10.6 the preview adds a value and asks before one is removed, by keyboard", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await page.goto(`${teamAddress}/provider`);
  const value = providerMembers(page).getByLabel("Value");
  await value.focus();
  await page.keyboard.type("backend");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("provider-members-notice")).toHaveText(
    "People with backend join as Member.",
  );
  await expect(value).toBeFocused();
  await expect(value).toHaveValue("");

  const removeButton = page.getByRole("button", { name: "Remove designers" });
  await removeButton.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("leave it at their next sign-in");
  await expectNoAxeViolationsInBothThemes(page, "the question about a value");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(removeButton).toBeFocused();

  await page.keyboard.press("Enter");
  await dialog.getByRole("button", { name: "Remove", exact: true }).press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(removeButton).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Members from Example" })).toBeFocused();
});

test("TM-10.1 the preview's other team pages have no Members from the provider", async ({
  page,
}) => {
  await page.goto(`${teamAddress}/owner`);
  await expect(page.getByRole("region", { name: "Pending invitations" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Members from/ })).toHaveCount(0);
});
