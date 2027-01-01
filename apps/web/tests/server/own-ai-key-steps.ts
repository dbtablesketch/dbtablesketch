// Steps with a person's own AI key (AI-13), for the tests against the real binary. Every key is built at
// run time.
import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";

export const ownKeyPath = "/api/account/assistant-key";
export const ownKey = "own-key-of-a-test-".repeat(2);

export const ownKeySection = (page: Page): Locator =>
  page.getByRole("region", { name: "Your own AI key", exact: true });
export const ownKeyRules = (page: Page): Locator =>
  page.getByRole("region", { name: "People's own keys", exact: true });
export const keyField = (page: Page): Locator =>
  ownKeySection(page).getByLabel("Key", { exact: true });
export const ownKeyButton = (page: Page, name: string): Locator =>
  ownKeySection(page).getByRole("button", { name, exact: true });
export const ownKeyNotice = (page: Page): Locator => page.getByTestId("own-ai-key-notice");
/** The line of the panel with whose key is used, the host and the model. */
export const keyOwnerLine = (page: Page): Locator => page.locator("[data-assistant-key-owner]");

type ListedAddress = { id: string; name: string };

/** The admin's list has exactly these addresses, by name. Answers the id of each. `admin` is signed in. */
export async function listAddresses(
  admin: APIRequestContext,
  addresses: Record<string, string>,
): Promise<Record<string, string>> {
  const answer = await admin.put("/api/instance/assistant", {
    data: {
      own_key_addresses: Object.entries(addresses).map(([name, address]) => ({
        name,
        kind: "openai_compatible",
        address,
      })),
    },
  });
  expect(answer.status()).toBe(200);
  const { own_key_addresses: listed } = (await answer.json()) as {
    own_key_addresses: ListedAddress[];
  };
  return Object.fromEntries(listed.map(({ id, name }) => [name, id]));
}

export async function allowOwnKeys(admin: APIRequestContext, areAllowed: boolean): Promise<void> {
  const answer = await admin.put("/api/instance/assistant", {
    data: { own_keys_allowed: areAllowed },
  });
  expect(answer.status()).toBe(200);
}

/** Whoever `person` is signed in as has a key for this provider of the list. */
export async function saveOwnKey(
  person: APIRequestContext,
  provider: string,
  usesInstance = false,
): Promise<void> {
  const answer = await person.put(ownKeyPath, {
    data: { provider, model: "own-model", key: ownKey, uses_instance: usesInstance },
  });
  expect(answer.status()).toBe(200);
}

/** The provider has only been asked with this key. */
export function expectAskedWith(requests: readonly { key: string | null }[], key: string): void {
  expect(requests.map((request) => request.key?.endsWith(key) ?? false)).toEqual(
    requests.map(() => true),
  );
}
