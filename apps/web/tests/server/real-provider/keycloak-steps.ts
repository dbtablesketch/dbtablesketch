// The steps of the tests that sign in at a real provider (TM-08.2, TM-10): Keycloak in a container that
// the `server e2e` job starts once with realm.json, on 127.0.0.1, with passwords made for the run. The
// tests share its three people, so only one test changes what a person has there. Every test has a server
// and a browser of its own. Without the container they are skipped, but never in CI.
import type { APIRequestContext, Locator, Page } from "@playwright/test";

import { setUpWithProvider, test as providerTest } from "../provider-steps";
import { expect } from "../server-fixture";

/** Somebody in the realm. */
export type OfficePerson = { username: string; name: string; email: string };

/** In the group designers, with a confirmed email. The test of the groups alone signs her in. */
export const mary: OfficePerson = {
  username: "mary",
  name: "Mary Shaw",
  email: "mary@office.example.com",
};

/** In no group, with a confirmed email. */
export const noah: OfficePerson = {
  username: "noah",
  name: "Noah Reed",
  email: "noah@office.example.com",
};

/** In no group, with an email Keycloak has not confirmed. */
export const olga: OfficePerson = {
  username: "olga",
  name: "Olga Lind",
  email: "olga@office.example.com",
};

/** The group of the realm, as its claim names it. */
export const designers = "designers";

/** What the job gives the container and the tests. */
function containerSetting(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === "") {
    throw new Error(`${name} is not set: the job starts Keycloak and sets it (ci.yml, server-e2e)`);
  }
  return value;
}

const keycloakAddress = () => containerSetting("KEYCLOAK_ADDRESS");
export const issuer = () => `${keycloakAddress()}/realms/office`;
export const clientSecret = () => containerSetting("KEYCLOAK_CLIENT_SECRET");

export const test = providerTest.extend<{ needsKeycloak: void }>({
  needsKeycloak: [
    // eslint-disable-next-line no-empty-pattern -- Playwright reads the needed fixtures from the pattern
    async ({}, use, testInfo) => {
      const isMissing = process.env.KEYCLOAK_ADDRESS === undefined;
      testInfo.skip(isMissing && !process.env.CI, "Keycloak runs only in CI");
      // On Linux a job in CI that did not start it fails (containerSetting).
      testInfo.skip(
        isMissing && process.platform !== "linux",
        "GitHub's Windows machines and Macs run no Linux containers, and Keycloak is one",
      );
      await use();
    },
    { auto: true },
  ],
});

/** Sets the server up with Keycloak, called Example as in the other tests; the page stays signed out. */
export async function setUpWithKeycloak(
  request: APIRequestContext,
  changes: Record<string, unknown> = {},
): Promise<void> {
  await setUpWithProvider(
    request,
    { issuer: issuer() },
    { client_secret: clientSecret(), ...changes },
  );
}

/** Keycloak's field for the password, which is there whenever it asks who somebody is. */
export const passwordField = (page: Page): Locator => page.locator("#password");

/** Fills in Keycloak's own page. Whoever signs in again may find their name there already. */
export async function signInOnKeycloakPage(page: Page, person: OfficePerson): Promise<void> {
  await expect(passwordField(page)).toBeVisible();
  expect(page.url().startsWith(`${issuer()}/`), "it is Keycloak's page").toBe(true);
  const usernameField = page.locator("#username");
  if (await usernameField.isVisible()) {
    await usernameField.fill(person.username);
  }
  await passwordField(page).fill(containerSetting("KEYCLOAK_PERSON_PASSWORD"));
  await page.getByRole("button", { name: "Sign In" }).click();
}

/** Keycloak's own requests for its admin. */
export class KeycloakAdmin {
  readonly #request: APIRequestContext;
  readonly #headers: Record<string, string>;

  private constructor(request: APIRequestContext, accessToken: string) {
    this.#request = request;
    this.#headers = { Authorization: `Bearer ${accessToken}` };
  }

  static async signIn(request: APIRequestContext): Promise<KeycloakAdmin> {
    const answer = await request.post(
      `${keycloakAddress()}/realms/master/protocol/openid-connect/token`,
      {
        form: {
          grant_type: "password",
          client_id: "admin-cli",
          username: "admin",
          password: containerSetting("KEYCLOAK_ADMIN_PASSWORD"),
        },
      },
    );
    expect(answer.status(), "Keycloak's admin signs in").toBe(200);
    const { access_token: accessToken } = (await answer.json()) as { access_token: string };
    return new KeycloakAdmin(request, accessToken);
  }

  /** The person's id there, which is the subject of their ID tokens. */
  async personId(person: OfficePerson): Promise<string> {
    return this.#onlyId(`users?exact=true&username=${person.username}`);
  }

  async addToDesigners(person: OfficePerson): Promise<void> {
    const answer = await this.#request.put(await this.#membershipAddress(person), {
      headers: this.#headers,
    });
    expect(answer.status()).toBe(204);
  }

  async removeFromDesigners(person: OfficePerson): Promise<void> {
    const answer = await this.#request.delete(await this.#membershipAddress(person), {
      headers: this.#headers,
    });
    expect(answer.status()).toBe(204);
  }

  async #membershipAddress(person: OfficePerson): Promise<string> {
    const groupId = await this.#onlyId(`groups?exact=true&search=${designers}`);
    return this.#adminAddress(`users/${await this.personId(person)}/groups/${groupId}`);
  }

  async #onlyId(path: string): Promise<string> {
    const answer = await this.#request.get(this.#adminAddress(path), { headers: this.#headers });
    expect(answer.status()).toBe(200);
    const found = (await answer.json()) as { id: string }[];
    expect(found).toHaveLength(1);
    return found[0]?.id ?? "";
  }

  #adminAddress(path: string): string {
    return `${keycloakAddress()}/admin/realms/office/${path}`;
  }
}
