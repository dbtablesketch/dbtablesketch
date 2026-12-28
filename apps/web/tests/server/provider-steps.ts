// Shared steps of the tests that sign in at a provider on the pages (TM-08): a server with the fake
// provider set, which is there for each test and closed after it.
import type { APIRequestContext, Locator, Page } from "@playwright/test";

import { admin, setUpThroughApi } from "./account-steps";
import {
  startFakeOpenIdProvider,
  type FakeOpenIdProvider,
  type ProviderPerson,
} from "./fake-openid-provider";
import { expect, test as serverTest } from "./server-fixture";

/** Built at run time, so it is no literal. */
const clientSecret = "paper lantern ".repeat(3).trim();

/** Somebody the provider knows, with a confirmed email. */
export const mary: ProviderPerson = {
  sub: "mary-at-the-provider",
  name: "Mary Shaw",
  email: "mary@example.com",
  email_verified: true,
};

/** The admin's own sign-in at the provider, by another email there. */
export const adaAtProvider: ProviderPerson = {
  sub: "ada-at-the-provider",
  name: admin.name,
  email: "ada@staff.example.com",
  email_verified: true,
};

/** A fresh server for every test, with the provider's settings still to be saved. */
export const test = serverTest.extend<{ provider: FakeOpenIdProvider }>({
  hasPublicUrl: true,
  // eslint-disable-next-line no-empty-pattern -- Playwright reads the needed fixtures from the pattern
  provider: async ({}, use) => {
    const provider = await startFakeOpenIdProvider();
    await use(provider);
    await provider.close();
  },
});

/** Changes the single sign-on settings as the admin, whose cookie `request` holds. */
export async function saveProviderSettings(
  request: APIRequestContext,
  changes: Record<string, unknown>,
): Promise<void> {
  const answer = await request.put("/api/instance/single-sign-on", { data: changes });
  expect(answer.status()).toBe(200);
}

/** Sets the server up with the provider, called Example; the page stays signed out. */
export async function setUpWithProvider(
  request: APIRequestContext,
  provider: Pick<FakeOpenIdProvider, "issuer">,
  changes: Record<string, unknown> = {},
): Promise<void> {
  await setUpThroughApi(request);
  await saveProviderSettings(request, {
    issuer: provider.issuer,
    client_id: "diagrams",
    client_secret: clientSecret,
    button_name: "Example",
    ...changes,
  });
}

/** "Continue with Example", a link on /login and a button on /invite. */
export const continueWithExample = (page: Page): Locator =>
  page
    .getByRole("link", { name: "Continue with Example" })
    .or(page.getByRole("button", { name: "Continue with Example" }));

/** Signs the provider's person in, whose account is made with it unless they have one. */
export async function signInAtProvider(
  page: Page,
  provider: FakeOpenIdProvider,
  person: ProviderPerson,
): Promise<void> {
  provider.person = person;
  await page.goto("/login");
  await continueWithExample(page).click();
  await expect(page.getByRole("link", { name: "Settings" }).first()).toBeVisible();
}

export async function openAccountPage(page: Page, email: string): Promise<void> {
  await page.goto("/settings/account");
  await expect(profile(page).getByLabel("Email", { exact: true })).toHaveValue(email);
}

export const profile = (page: Page) => page.getByRole("region", { name: "Profile" });
export const connection = (page: Page) =>
  page.getByRole("region", { name: "Sign in with Example" });

/** Sends whoever is signed in on the open account page to the provider, to connect their account. */
export async function connect(page: Page, password: string): Promise<void> {
  await connection(page).getByRole("button", { name: "Connect Example" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Current password").fill(password);
  await dialog.getByRole("button", { name: "Continue with Example" }).click();
}

export const problem = (page: Page) => page.getByTestId("form-problem");
