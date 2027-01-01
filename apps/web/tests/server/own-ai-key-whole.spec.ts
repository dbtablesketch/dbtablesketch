// A person's own AI key from the first visit to its deletion (AI-13), against the real binary and two
// providers inside the test: a member of the shop's team finds the entry in the AI menu, sets a key, tries
// it, applies what the assistant suggests, goes over to the server's AI once the admin has set one up, and
// deletes the key. After each step the requests of both providers are counted.
import type { Page } from "@playwright/test";

import { applyChanges, changeReview, expectReview } from "../e2e/change-review-pages";
import { shareShopWithMember } from "./access-steps";
import {
  askAssistant,
  assistantButton,
  assistantField,
  assistantPanel,
  lastAnswer,
  openAiMenu,
  setAssistant,
  suggest,
  suggestionReviewTitle,
  viewChanges,
  wishlistOperations,
} from "./assistant-steps";
import { openOnlineShop, storedDocument } from "./diagram-steps";
import {
  startFakeAssistantProvider,
  turnForTestRequest,
  type ModelTurn,
} from "./fake-assistant-provider";
import {
  expectAskedWith,
  keyField,
  keyOwnerLine,
  listAddresses,
  ownKey,
  ownKeyButton,
  ownKeyNotice,
  ownKeySection,
} from "./own-ai-key-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

async function storedTableNames(page: Page): Promise<string[]> {
  return (await storedDocument(page)).document.schema.tables.map(({ name }) => name);
}

test("AI-13.1 AI-13.3 AI-13.4 AI-13.6 AI-13.8 from the entry of the AI menu to the deleted key", async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  let ownTurns: ModelTurn[] = [];
  const own = await startFakeAssistantProvider(
    "openai_compatible",
    (providerRequest) => ownTurns.shift() ?? turnForTestRequest(providerRequest),
  );
  const instance = await startFakeAssistantProvider("openai_compatible", () => ({
    text: "From the server's.",
  }));
  const requestCounts = () => [own.requests.length, instance.requests.length];
  try {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await shareShopWithMember(page, request, "edit");
    await listAddresses(request, { "Local models": own.address });

    // The admin has set no provider up, so the menu leads to the settings.
    await openOnlineShop(page);
    const entry = (await openAiMenu(page)).first();
    await expect(entry).toContainText("Use your own AI key");
    await entry.click();
    const section = ownKeySection(page);
    await expect(section.getByRole("heading", { name: "Your own AI key" })).toBeFocused();
    await section
      .getByRole("combobox", { name: "Provider" })
      .selectOption({ label: `Local models (${own.host})` });
    await section.getByLabel("Model", { exact: true }).fill("own-model");
    await keyField(page).fill(ownKey);
    await ownKeyButton(page, "Save AI key").click();
    await expect(ownKeyNotice(page)).toHaveText("Your AI key is saved.");
    await ownKeyButton(page, "Send a test request").click();
    await expect(section.getByTestId("assistant-test-passed")).toContainText("own-model");
    expect(requestCounts()).toEqual([1, 0]);

    await openOnlineShop(page);
    await (await openAiMenu(page)).first().click();
    await expect(assistantPanel(page)).toContainText(`Your messages go to ${own.host}`);
    await expect(assistantPanel(page)).toContainText("Your own key pays for your questions.");
    await assistantButton(page, "Continue").click();
    await expect(assistantField(page)).toBeFocused();
    ownTurns = [suggest(wishlistOperations), { text: "Here are the wishlists." }];
    await askAssistant(page, "People ask for wishlists.");
    await expect(lastAnswer(page)).toContainText("Here are the wishlists.");
    await viewChanges(page).click();
    await expectReview(page, suggestionReviewTitle);
    await applyChanges(page).click();
    await expect(changeReview(page)).toHaveCount(0);
    await expect(lastAnswer(page)).toContainText("Applied:");
    await expect.poll(() => storedTableNames(page)).toContain("wishlists");
    expect(requestCounts()).toEqual([3, 0]);

    // A provider of the admin changes nothing for who has a key, until they choose it.
    await setAssistant(request, instance);
    await openOnlineShop(page);
    await expect(keyOwnerLine(page)).toContainText(`Your own key: own-model at ${own.host}`);
    ownTurns = [{ text: "From my own." }];
    await askAssistant(page, "How many tables are there?");
    await expect(lastAnswer(page)).toContainText("From my own.");
    expect(requestCounts()).toEqual([4, 0]);

    await keyOwnerLine(page).getByRole("link", { name: "Change" }).click();
    await page.getByRole("switch", { name: "Use the server's AI in place of my key" }).check();
    await ownKeyButton(page, "Save AI key").click();
    await expect(ownKeyNotice(page)).toHaveText("Saved. Your questions go to the server's AI.");
    await openOnlineShop(page);
    await expect(assistantPanel(page)).toContainText("The admin of this instance chose it");
    expect(requestCounts()).toEqual([4, 0]);
    await assistantButton(page, "Continue").click();
    await askAssistant(page, "And columns?");
    await expect(lastAnswer(page)).toContainText("From the server's.");
    expect(requestCounts()).toEqual([4, 1]);

    await keyOwnerLine(page).getByRole("link", { name: "Change" }).click();
    await ownKeyButton(page, "Delete").click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete key", exact: true }).click();
    await expect(ownKeyNotice(page)).toHaveText("Your AI key is deleted.");
    await openOnlineShop(page);
    await expect(keyOwnerLine(page)).toContainText(`The server's AI: example-model`);
    await askAssistant(page, "And relationships?");
    await expect.poll(requestCounts).toEqual([4, 2]);
    await expect(lastAnswer(page)).toContainText("From the server's.");

    expectAskedWith(own.requests, ownKey);
    expect(instance.requests.filter(({ key }) => key?.includes(ownKey))).toHaveLength(0);
  } finally {
    await Promise.all([own.close(), instance.close()]);
  }
});
