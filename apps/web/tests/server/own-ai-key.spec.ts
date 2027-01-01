// A person's own AI key in their settings and in the panel (AI-13.1, AI-13.4, AI-13.8), against the real
// binary and providers inside the test.
import { expectNoAxeViolationsInBothThemes } from "../e2e/shared-view-pages";
import { placesKeeping } from "./account-steps";
import {
  askAssistant,
  assistantButton,
  assistantPanel,
  assistantTab,
  lastAnswer,
  openAgreedAssistant,
  setAssistant,
} from "./assistant-steps";
import { openOnlineShop, storeOnlineShop } from "./diagram-steps";
import { startFakeAssistantProvider, turnForTestRequest } from "./fake-assistant-provider";
import {
  expectAskedWith,
  keyField,
  keyOwnerLine,
  listAddresses,
  ownKey,
  ownKeyButton,
  ownKeyNotice,
  ownKeyPath,
  ownKeyRules,
  ownKeySection,
  saveOwnKey,
} from "./own-ai-key-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

test("AI-13.1 AI-13.8 a person sets a key and tests it, and only the save has it", async ({
  page,
}) => {
  const provider = await startFakeAssistantProvider("openai_compatible", turnForTestRequest);
  try {
    await storeOnlineShop(page);
    await listAddresses(page.request, { "Local models": provider.address });
    const requestsWithKey: string[] = [];
    const answers: Promise<string>[] = [];
    page.on("request", (request) => {
      if (request.postData()?.includes(ownKey) || request.url().includes(ownKey)) {
        requestsWithKey.push(`${request.method()} ${new URL(request.url()).pathname}`);
      }
    });
    page.on("response", (response) => {
      if (new URL(response.url()).pathname.startsWith("/api/")) {
        answers.push(response.text().catch(() => ""));
      }
    });

    await page.goto("/settings/account");
    const section = ownKeySection(page);
    await expect(ownKeyButton(page, "Send a test request")).toBeDisabled();
    const providerSelect = section.getByRole("combobox", { name: "Provider" });
    await providerSelect.selectOption({ label: `Local models (${provider.host})` });
    await expect(page.getByTestId("own-ai-key-unencrypted")).toContainText("is not encrypted");
    await section.getByLabel("Model", { exact: true }).fill("own-model");
    // A browser offers to keep what is typed into a password field, as a password of this site.
    await expect(keyField(page)).toHaveAttribute("type", "text");
    await expect(keyField(page)).toHaveAttribute("autocomplete", "off");
    await expect(keyField(page)).toHaveCSS("-webkit-text-security", "disc");
    await keyField(page).fill(ownKey);
    await ownKeyButton(page, "Save AI key").click();
    await expect(ownKeyNotice(page)).toHaveText("Your AI key is saved.");
    await expect(keyField(page)).toHaveCount(0);

    await ownKeyButton(page, "Send a test request").click();
    await expect(section.getByTestId("assistant-test-passed")).toContainText(
      "own-model read the whole request and called the tool.",
    );
    expect(provider.requests).toHaveLength(1);
    expectAskedWith(provider.requests, ownKey);

    await page.reload();
    await expect(section).toContainText("A key is set.");
    await ownKeyButton(page, "Replace").click();
    await expect(keyField(page)).toHaveValue("");
    expect(await page.content()).not.toContain(ownKey);
    expect(await placesKeeping(page, ownKey)).toEqual([]);
    expect(requestsWithKey).toEqual([`PUT ${ownKeyPath}`]);
    expect((await Promise.all(answers)).filter((text) => text.includes(ownKey))).toHaveLength(0);
    await expectNoAxeViolationsInBothThemes(page, "the account settings with an own AI key");
  } finally {
    await provider.close();
  }
});

test("AI-13.8 a test that fails says its step, and a failed question is shown to its person and not to the admin", async ({
  page,
}) => {
  const provider = await startFakeAssistantProvider("openai_compatible", () => ({
    status: 401,
    code: "invalid_api_key",
  }));
  try {
    await storeOnlineShop(page);
    const ids = await listAddresses(page.request, { "Local models": provider.address });
    await saveOwnKey(page.request, ids["Local models"]!);
    await openOnlineShop(page);
    await openAgreedAssistant(page);
    await askAssistant(page, "How many tables are there?");
    await expect(assistantPanel(page).getByRole("alert")).toContainText(
      "The provider refused your own key.",
    );

    await keyOwnerLine(page).getByRole("link", { name: "Change" }).click();
    const section = ownKeySection(page);
    await expect(section.getByRole("heading", { name: "Your own AI key" })).toBeFocused();
    await expect(section.getByTestId("assistant-last-failure")).toContainText(
      "Status 401, code assistant_key_refused.",
    );
    await ownKeyButton(page, "Send a test request").click();
    await expect(section.getByTestId("form-problem")).toContainText(
      "The test failed at signing in.",
    );

    await page.goto("/settings/instance");
    await expect(ownKeyRules(page)).toContainText("Local models");
    await expect(page.getByTestId("assistant-last-failure")).toHaveCount(0);
  } finally {
    await provider.close();
  }
});

test("AI-13.4 with both the own key is used, the switch chooses the server's, and each is agreed to by itself", async ({
  page,
}) => {
  const instance = await startFakeAssistantProvider("openai_compatible", () => ({
    text: "From the server's.",
  }));
  const own = await startFakeAssistantProvider("openai_compatible", () => ({
    text: "From my own.",
  }));
  try {
    await storeOnlineShop(page);
    await setAssistant(page.request, instance);
    const ids = await listAddresses(page.request, { "Local models": own.address });
    await openOnlineShop(page);
    await openAgreedAssistant(page);
    await expect(keyOwnerLine(page)).toContainText(
      `The server's AI: example-model at ${instance.host}`,
    );

    await saveOwnKey(page.request, ids["Local models"]!);
    await openOnlineShop(page);
    await expect(keyOwnerLine(page)).toContainText(`Your own key: own-model at ${own.host}`);
    await expect(assistantPanel(page)).toContainText("Your own key pays for your questions.");
    expect([instance.requests.length, own.requests.length]).toEqual([0, 0]);
    await assistantButton(page, "Continue").click();
    await askAssistant(page, "How many tables are there?");
    await expect(lastAnswer(page)).toContainText("From my own.");
    expect([instance.requests.length, own.requests.length]).toEqual([0, 1]);
    expectAskedWith(own.requests, ownKey);

    await keyOwnerLine(page).getByRole("link", { name: "Change" }).click();
    await page.getByRole("switch", { name: "Use the server's AI in place of my key" }).check();
    await ownKeyButton(page, "Save AI key").click();
    await expect(ownKeyNotice(page)).toHaveText("Saved. Your questions go to the server's AI.");
    await openOnlineShop(page);
    await expect(keyOwnerLine(page)).toContainText("The server's AI:");
    // The chat goes on, and this browser remembers what was agreed to for the server's.
    await expect(lastAnswer(page)).toContainText("From my own.");
    await askAssistant(page, "And columns?");
    await expect(lastAnswer(page)).toContainText("From the server's.");
    expect([instance.requests.length, own.requests.length]).toEqual([1, 1]);
    expect(instance.requests[0]?.key ?? "").not.toContain(ownKey);
  } finally {
    await Promise.all([instance.close(), own.close()]);
  }
});

test("AI-13.4 a refused own key never falls back to the server's", async ({ page }) => {
  const instance = await startFakeAssistantProvider("openai_compatible", () => ({
    text: "From the server's.",
  }));
  const own = await startFakeAssistantProvider("openai_compatible", () => ({
    status: 401,
    code: "invalid_api_key",
  }));
  try {
    await storeOnlineShop(page);
    await setAssistant(page.request, instance);
    const ids = await listAddresses(page.request, { "Local models": own.address });
    await saveOwnKey(page.request, ids["Local models"]!);
    await openOnlineShop(page);
    await expect(assistantTab(page)).toBeVisible();
    await openAgreedAssistant(page);
    await askAssistant(page, "How many tables are there?");
    await expect(assistantPanel(page).getByRole("alert")).toContainText(
      "The provider refused your own key.",
    );
    await expect(keyOwnerLine(page)).toContainText("Your own key:");
    expect([instance.requests.length, own.requests.length]).toEqual([0, 1]);
  } finally {
    await Promise.all([instance.close(), own.close()]);
  }
});
