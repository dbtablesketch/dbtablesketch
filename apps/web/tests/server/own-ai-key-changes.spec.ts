// What changes about a person's own AI key while the panel is open (AI-13.4, AI-13.5): nothing goes to
// another provider before the person has read of it.
import type { APIRequestContext, Page } from "@playwright/test";

import {
  askAssistant,
  assistantButton,
  assistantField,
  assistantPanel,
  lastAnswer,
  openAgreedAssistant,
  setAssistant,
} from "./assistant-steps";
import { openOnlineShop, storeOnlineShop } from "./diagram-steps";
import { startFakeAssistantProvider, type FakeAssistantProvider } from "./fake-assistant-provider";
import {
  allowOwnKeys,
  keyOwnerLine,
  listAddresses,
  ownKeyButton,
  ownKeySection,
  saveOwnKey,
} from "./own-ai-key-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const question = "How many tables are there?";

type Providers = { instance: FakeAssistantProvider; own: FakeAssistantProvider };

/** The online shop with the panel open and agreed to, asking with the person's own key. */
async function withOwnKey(
  page: Page,
  hasInstanceProvider: boolean,
  run: (providers: Providers, addressId: string) => Promise<void>,
): Promise<void> {
  const instance = await startFakeAssistantProvider("openai_compatible", () => ({
    text: "From the server's.",
  }));
  const own = await startFakeAssistantProvider("openai_compatible", () => ({
    text: "From my own.",
  }));
  try {
    await storeOnlineShop(page);
    if (hasInstanceProvider) {
      await setAssistant(page.request, instance);
    }
    const ids = await listAddresses(page.request, { "Local models": own.address });
    await saveOwnKey(page.request, ids["Local models"]!);
    await openOnlineShop(page);
    await openAgreedAssistant(page);
    await run({ instance, own }, ids["Local models"]!);
  } finally {
    await Promise.all([instance.close(), own.close()]);
  }
}

const changes: {
  name: string;
  make: (request: APIRequestContext, addressId: string) => Promise<unknown>;
  /** What the section says afterwards of the key. */
  said: string;
  /** Whether the panel still tells the two keys apart. */
  isOwnerShown: boolean;
}[] = [
  {
    name: "the admin turns own keys off",
    make: (request) => allowOwnKeys(request, false),
    said: "turned off people's own keys",
    isOwnerShown: false,
  },
  {
    name: "the admin removes the address",
    make: (request) => listAddresses(request, {}),
    said: "removed its provider from the list",
    isOwnerShown: true,
  },
  {
    name: "the person switches to the server's AI",
    make: (request, addressId) => saveOwnKey(request, addressId, true),
    said: "A key is set.",
    isOwnerShown: true,
  },
];

for (const { name, make, said, isOwnerShown } of changes) {
  test(`AI-13.4 AI-13.5 when ${name}, the open panel asks for the consent again before anything is sent`, async ({
    page,
  }) => {
    await withOwnKey(page, true, async ({ instance, own }, addressId) => {
      await make(page.request, addressId);
      await askAssistant(page, question);
      await expect(assistantPanel(page)).toContainText(`Your messages now go to ${instance.host}`);
      await expect(assistantPanel(page)).toContainText("The admin of this instance chose it");
      await expect(keyOwnerLine(page)).toHaveCount(isOwnerShown ? 1 : 0);
      expect([instance.requests.length, own.requests.length]).toEqual([0, 0]);

      await assistantButton(page, "Continue").click();
      await expect(assistantField(page)).toHaveValue(question);
      await assistantField(page).press("Enter");
      await expect(lastAnswer(page)).toContainText("From the server's.");
      expect([instance.requests.length, own.requests.length]).toEqual([1, 0]);

      await page.goto("/settings/account");
      await expect(ownKeySection(page)).toContainText(said);
      await expect(ownKeyButton(page, "Delete")).toBeVisible();
    });
  });
}

test("AI-13.5 without a provider of the server the panel says that the own key is not used, and keeps the question", async ({
  page,
}) => {
  await withOwnKey(page, false, async ({ own }) => {
    await listAddresses(page.request, {});
    await askAssistant(page, question);
    await expect(assistantPanel(page).getByRole("alert")).toContainText(
      "Your own key is not used any more",
    );
    await expect(assistantField(page)).toHaveValue(question);
    expect(own.requests).toHaveLength(0);

    await keyOwnerLine(page).getByRole("link", { name: "Change" }).click();
    await expect(ownKeySection(page)).toContainText("removed its provider from the list");
    await ownKeyButton(page, "Delete").click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete key", exact: true }).click();
    await expect(page.getByTestId("own-ai-key-notice")).toHaveText("Your AI key is deleted.");
  });
});
