// Single sign-on in the settings (TM-08.1, TM-08.8, and TM-10.1 and TM-10.6 on a team's page) against the
// real binary and a provider inside the test. The client secret is built at run time.
import type { APIRequestContext, Page } from "@playwright/test";

import { expectNoAxeViolationsInBothThemes } from "../e2e/shared-view-pages";
import {
  admin,
  openInstanceSettings,
  openSignUpThroughApi,
  setUpThroughApi,
  signInPage,
  signUpMemberInPage,
} from "./account-steps";
import { startFakeOpenIdProvider } from "./fake-openid-provider";
import { expect, test } from "./server-fixture";
import { makeTeamOfThree, peopleByRole } from "./team-steps";

const settingsPath = "/api/instance/single-sign-on";
const clientSecret = "paper lantern ".repeat(3).trim();

const section = (page: Page) => page.getByRole("region", { name: "Single sign-on" });
const saveButton = (page: Page) => page.getByRole("button", { name: "Save single sign-on" });
const savedNotice = (page: Page) => page.getByTestId("single-sign-on-saved");
const passwordSwitch = (page: Page) =>
  page.getByRole("switch", { name: "Sign in with a password" });
const providerMembers = (page: Page) => page.getByRole("region", { name: "Members from Example" });

async function openSection(page: Page): Promise<void> {
  await signInPage(page, admin);
  await openInstanceSettings(page);
  await expect(section(page).getByLabel("Issuer")).toBeVisible();
}

async function readSettings(request: APIRequestContext): Promise<Record<string, unknown>> {
  const answer = await request.get(settingsPath);
  expect(answer.status()).toBe(200);
  return (await answer.json()) as Record<string, unknown>;
}

async function saveThroughApi(
  request: APIRequestContext,
  changes: Record<string, unknown>,
): Promise<void> {
  expect((await request.put(settingsPath, { data: changes })).status()).toBe(200);
}

function settingsOfProvider(issuer: string): Record<string, unknown> {
  return { issuer, client_id: "diagrams", client_secret: clientSecret, button_name: "Example" };
}

test.describe("with a public URL", () => {
  test.use({ hasPublicUrl: true });

  test("TM-08.1 the admin sets a provider, and the client secret is not on the page again", async ({
    page,
    request,
    server,
  }) => {
    const provider = await startFakeOpenIdProvider();
    try {
      await setUpThroughApi(request);
      await openSection(page);
      await expect(section(page).getByLabel("Redirect address")).toHaveValue(
        `${server.origin}/api/auth/oidc/callback`,
      );
      await expect(saveButton(page)).toBeDisabled();
      await section(page).getByLabel("Issuer").fill(provider.issuer);
      await section(page).getByLabel("Client ID").fill("diagrams");
      await section(page).getByLabel("Client secret").fill(clientSecret);
      await section(page).getByLabel("Name of the provider").fill("Example");
      await saveButton(page).click();
      await expect(savedNotice(page)).toHaveText("Single sign-on settings saved.");
      expect(await readSettings(request)).toMatchObject({
        issuer: provider.issuer,
        client_id: "diagrams",
        client_secret_set: true,
        button_name: "Example",
        problem: null,
      });

      await expect(section(page).getByLabel("Client secret")).toHaveValue("");
      await expect(section(page)).toContainText("A client secret is saved.");
      await page.reload();
      await expect(section(page).getByLabel("Issuer")).toHaveValue(provider.issuer);
      await expect(section(page).getByLabel("Client secret")).toHaveValue("");
      expect(await page.content()).not.toContain(clientSecret);
      await expectNoAxeViolationsInBothThemes(page, "the instance settings with a provider");
    } finally {
      await provider.close();
    }
  });

  test("TM-08.1 a provider that is not there or calls itself otherwise shows under the issuer", async ({
    page,
    request,
  }) => {
    const mismatchedProvider = await startFakeOpenIdProvider("https://login.example.com");
    const stoppedProvider = await startFakeOpenIdProvider();
    await stoppedProvider.close();
    try {
      await setUpThroughApi(request);
      await openSection(page);
      const issuer = section(page).getByLabel("Issuer");
      await section(page).getByLabel("Client ID").fill("diagrams");
      await section(page).getByLabel("Client secret").fill(clientSecret);
      for (const [address, message] of [
        [stoppedProvider.issuer, "no provider it can use at this address"],
        [mismatchedProvider.issuer, "calls itself by another one"],
        ["http://login.example.com", "starts with https://"],
      ] as const) {
        await issuer.fill(address);
        await saveButton(page).click();
        await expect(section(page).locator("#single-sign-on-issuer-error")).toContainText(message);
        await expect(issuer).toBeFocused();
      }
      expect((await readSettings(request)).issuer).toBe("");
    } finally {
      await mismatchedProvider.close();
    }
  });

  test("TM-08.8 passwords are turned off after a question that counts who has not connected", async ({
    page,
    request,
  }) => {
    const provider = await startFakeOpenIdProvider();
    try {
      await setUpThroughApi(request);
      await openSection(page);
      await expect(passwordSwitch(page)).toBeDisabled();
      await saveThroughApi(request, settingsOfProvider(provider.issuer));
      await page.reload();
      await passwordSwitch(page).uncheck();
      await saveButton(page).click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toContainText(
        "1 person has not connected their account to Example yet.",
      );
      await dialog.getByRole("button", { name: "Cancel" }).click();
      expect((await readSettings(request)).password_sign_in).toBe(true);

      await saveButton(page).click();
      await dialog.getByRole("button", { name: "Turn off passwords" }).click();
      await expect(savedNotice(page)).toHaveText("Single sign-on settings saved.");
      expect((await readSettings(request)).password_sign_in).toBe(false);

      // Without a provider nobody but an admin could sign in, so it cannot be taken away now.
      await section(page).getByLabel("Issuer").fill("");
      await saveButton(page).click();
      await expect(section(page).locator("#single-sign-on-password-sign-in-error")).toContainText(
        "People need a provider",
      );
      expect((await readSettings(request)).issuer).toBe(provider.issuer);
    } finally {
      await provider.close();
    }
  });

  test("TM-10.1 TM-10.6 a team's admin adds a value and removes it, and a member sees none of it", async ({
    page,
    request,
  }) => {
    const provider = await startFakeOpenIdProvider();
    try {
      const teamId = await makeTeamOfThree(page, request);
      const teamAddress = `/settings/teams/${teamId}`;
      const valuesPath = `/api/teams/${teamId}/claim-values`;
      const readValues = async () => (await request.get(valuesPath)).json();
      await saveThroughApi(request, settingsOfProvider(provider.issuer));
      await signInPage(page, peopleByRole.admin);

      const refusedValues = page.waitForResponse(`**${valuesPath}`);
      await page.goto(teamAddress);
      expect((await refusedValues).status()).toBe(404);
      await expect(page.getByRole("region", { name: "Pending invitations" })).toBeVisible();
      await expect(providerMembers(page)).toHaveCount(0);

      await saveThroughApi(request, { sso_groups_claim: "groups" });
      await page.reload();
      await providerMembers(page).getByLabel("Value").fill("/staff/leads");
      await providerMembers(page).getByLabel("Role").selectOption("admin");
      await providerMembers(page).getByRole("button", { name: "Add", exact: true }).click();
      await expect(page.getByTestId("provider-members-notice")).toHaveText(
        "People with /staff/leads join as Admin.",
      );
      expect(await readValues()).toEqual([{ value: "/staff/leads", role: "admin" }]);
      await expectNoAxeViolationsInBothThemes(page, "a team with members from the provider");

      await page.getByRole("button", { name: "Remove /staff/leads" }).click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toContainText("leave it at their next sign-in");
      await dialog.getByRole("button", { name: "Remove", exact: true }).click();
      await expect(dialog).toHaveCount(0);
      await expect(providerMembers(page)).toContainText("No value yet");
      expect(await readValues()).toEqual([]);

      await signInPage(page, peopleByRole.member);
      await page.goto(teamAddress);
      await expect(page.getByRole("region", { name: "Leave team" })).toBeVisible();
      await expect(providerMembers(page)).toHaveCount(0);
    } finally {
      await provider.close();
    }
  });
});

test.describe("with a provider from the environment", () => {
  test.use({
    hasPublicUrl: true,
    serverSettings: {
      DBTABLESKETCH_SSO_ISSUER: "https://login.example.com",
      DBTABLESKETCH_SSO_CLIENT_ID: "diagrams",
      DBTABLESKETCH_SSO_CLIENT_SECRET: clientSecret,
    },
  });

  test("TM-08.1 what the environment sets is shown and cannot be changed", async ({
    page,
    request,
  }) => {
    await setUpThroughApi(request);
    await openSection(page);
    const issuer = section(page).getByLabel("Issuer");
    await expect(issuer).toHaveValue("https://login.example.com");
    await expect(issuer).not.toBeEditable();
    await expect(section(page).getByLabel("Client secret")).not.toBeEditable();
    await expect(section(page).getByLabel("Client secret")).toHaveValue("");
    await expect(section(page).locator("#single-sign-on-issuer-hint")).toHaveText(
      "Set by the environment.",
    );

    // The others are saved without the fields the server would refuse.
    await section(page).getByLabel("Hours until people sign in again").fill("12");
    await saveButton(page).click();
    await expect(savedNotice(page)).toHaveText("Single sign-on settings saved.");
    expect((await readSettings(request)).sso_session_hours).toBe(12);
  });
});

test("TM-08.1 without a public URL the section names the setting, and no provider is saved", async ({
  page,
  request,
}) => {
  const provider = await startFakeOpenIdProvider();
  try {
    await setUpThroughApi(request);
    await openSection(page);
    await expect(section(page)).toContainText("Set DBTABLESKETCH_PUBLIC_URL on the server");
    await expect(section(page).getByLabel("Redirect address")).toHaveCount(0);
    await section(page).getByLabel("Issuer").fill(provider.issuer);
    await section(page).getByLabel("Client ID").fill("diagrams");
    await section(page).getByLabel("Client secret").fill(clientSecret);
    await saveButton(page).click();
    await expect(section(page).getByTestId("form-problem")).toContainText(
      "DBTABLESKETCH_PUBLIC_URL",
    );
    expect((await readSettings(request)).issuer).toBe("");
  } finally {
    await provider.close();
  }
});

test("TM-08.1 a member never sees the Single sign-on section", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);
  await signUpMemberInPage(page);
  await page.goto("/settings/instance");
  await expect(page).toHaveURL(`${server.origin}/settings/account`);
  await expect(page.getByRole("region", { name: "Profile" })).toBeVisible();
  await expect(section(page)).toHaveCount(0);
});
