// A person's own AI key without a mouse (AI-13.8), against the real binary: both sections by keyboard, with
// where the focus is after each step, what a screen reader hears, and axe on each state in both themes.
import type { Locator, Page } from "@playwright/test";

import { expectNoAxeViolationsInBothThemes } from "../e2e/shared-view-pages";
import { openInstanceSettings, setUpThroughApi } from "./account-steps";
import { tabTo } from "./assistant-steps";
import {
  startFakeAssistantProvider,
  turnForTestRequest,
  type ModelTurn,
  type ProviderRefusal,
} from "./fake-assistant-provider";
import {
  keyField,
  listAddresses,
  ownKey,
  ownKeyButton,
  ownKeyNotice,
  ownKeyRules,
  ownKeySection,
  saveOwnKey,
} from "./own-ai-key-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1280, height: 900 } });

async function pressTo(page: Page, key: "Tab" | "Shift+Tab", target: Locator): Promise<void> {
  await page.keyboard.press(key);
  await expect(target).toBeFocused();
}

test("AI-13.8 a person sets, tests and deletes their key by keyboard, and the focus is never lost", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const refusals: ProviderRefusal[] = [];
  const provider = await startFakeAssistantProvider(
    "openai_compatible",
    (request): ModelTurn | ProviderRefusal => refusals.shift() ?? turnForTestRequest(request),
  );
  try {
    await setUpThroughApi(page.request);
    await listAddresses(page.request, { "Local models": provider.address });
    await page.goto("/settings/account#own-ai-key");
    const section = ownKeySection(page);
    const heading = section.getByRole("heading", { name: "Your own AI key" });
    const providerSelect = section.getByRole("combobox", { name: "Provider" });
    const sendButton = ownKeyButton(page, "Send a test request");
    const replaceButton = ownKeyButton(page, "Replace");
    await expect(heading).toBeFocused();
    await pressTo(page, "Tab", providerSelect);
    await providerSelect.selectOption({ label: `Local models (${provider.host})` });
    await expect(section.getByRole("status").filter({ hasText: "not encrypted" })).toBeVisible();
    await pressTo(page, "Tab", section.getByLabel("Model", { exact: true }));
    await page.keyboard.type("own-model");
    await pressTo(page, "Tab", keyField(page));
    await page.keyboard.type(ownKey);
    await pressTo(page, "Tab", ownKeyButton(page, "Save AI key"));
    await page.keyboard.press("Enter");
    await expect(ownKeyNotice(page)).toHaveText("Your AI key is saved.");
    await expect(ownKeyNotice(page)).toHaveAttribute("role", "status");
    await expect(replaceButton).toBeFocused();
    await expectNoAxeViolationsInBothThemes(page, "a saved own AI key");

    await pressTo(page, "Tab", ownKeyButton(page, "Delete"));
    await pressTo(page, "Tab", sendButton);
    // A screen reader says what comes into a status that is there already.
    const passed = section.getByTestId("assistant-test-passed");
    await expect(passed).toHaveAttribute("role", "status");
    await expect(passed).toHaveText("");
    await page.keyboard.press("Enter");
    await expect(passed).toContainText("own-model read the whole request");
    await expect(sendButton).toBeFocused();
    await expectNoAxeViolationsInBothThemes(page, "a test request that passed");

    refusals.push({ status: 401, code: "invalid_api_key" });
    await page.keyboard.press("Enter");
    await expect(section.getByRole("alert")).toContainText("The test failed at signing in.");
    await expect(passed).toHaveText("");
    await expect(sendButton).toBeFocused();
    await expectNoAxeViolationsInBothThemes(page, "a test request that failed");

    // A save from a field that stays goes back to that field.
    await tabTo(page, section.getByLabel("Model", { exact: true }));
    await page.keyboard.press("End");
    await page.keyboard.type("-2");
    await page.keyboard.press("Enter");
    await expect(ownKeyNotice(page)).toHaveText("Your AI key is saved.");
    await expect(section.getByLabel("Model", { exact: true })).toBeFocused();

    await pressTo(page, "Tab", replaceButton);
    await page.keyboard.press("Enter");
    await expect(keyField(page)).toBeFocused();
    await page.keyboard.type(ownKey);
    await page.keyboard.press("Enter");
    await expect(ownKeyNotice(page)).toHaveText("Your AI key is saved.");
    await expect(replaceButton).toBeFocused();

    await pressTo(page, "Tab", ownKeyButton(page, "Delete"));
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Delete your AI key?" });
    await expect(dialog).toBeVisible();
    await expectNoAxeViolationsInBothThemes(page, "the dialog to delete an own AI key");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(ownKeyButton(page, "Delete")).toBeFocused();
    await page.keyboard.press("Enter");
    await tabTo(page, dialog.getByRole("button", { name: "Delete key", exact: true }));
    await page.keyboard.press("Enter");
    await expect(dialog).toHaveCount(0);
    await expect(ownKeyNotice(page)).toHaveText("Your AI key is deleted.");
    await expect(heading).toBeFocused();
    await expectNoAxeViolationsInBothThemes(page, "a deleted own AI key");
  } finally {
    await provider.close();
  }
});

test("AI-13.8 AI-13.5 the admin's switch and list work by keyboard, and the focus is never lost", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await setUpThroughApi(page.request);
  const ids = await listAddresses(page.request, {
    "Company models": "https://models.example.com/v1",
  });
  await saveOwnKey(page.request, ids["Company models"]!);
  await openInstanceSettings(page);
  const rules = ownKeyRules(page);
  const notice = page.getByTestId("own-key-rules-notice");
  const allowedSwitch = rules.getByRole("switch", { name: "People can use their own key" });
  const nameField = rules.getByRole("textbox", { name: "Name" });
  const listHeading = rules.getByRole("heading", { name: "More addresses to choose from" });
  const removeButton = (name: string) => rules.getByRole("button", { name: `Remove ${name}` });

  await allowedSwitch.focus();
  await expect(notice).toHaveAttribute("role", "status");
  await page.keyboard.press("Space");
  await expect(notice).toHaveText("People's own keys are not used any more.");
  await expect(allowedSwitch).toBeFocused();
  await page.keyboard.press("Space");
  await expect(notice).toHaveText("People can use their own key now.");
  await expect(allowedSwitch).toBeFocused();

  await pressTo(page, "Tab", removeButton("Company models"));
  await pressTo(page, "Tab", nameField);
  await page.keyboard.type("Local models");
  await pressTo(page, "Tab", rules.getByRole("combobox"));
  await pressTo(page, "Tab", rules.getByRole("textbox", { name: "Address" }));
  await page.keyboard.type("http://localhost:11434/v1");
  await expect(rules.getByRole("status").filter({ hasText: "unencrypted" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(notice).toHaveText("Local models is in the list.");
  await expect(nameField).toBeFocused();
  await expectNoAxeViolationsInBothThemes(page, "the list of addresses for own AI keys");

  // Nobody uses this one, so nothing is asked.
  await pressTo(page, "Shift+Tab", removeButton("Local models"));
  await page.keyboard.press("Enter");
  await expect(notice).toHaveText("Local models is not in the list any more.");
  await expect(listHeading).toBeFocused();

  await pressTo(page, "Tab", removeButton("Company models"));
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("1 person has a key for it.");
  await expectNoAxeViolationsInBothThemes(page, "the dialog to remove an address");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(removeButton("Company models")).toBeFocused();
  await page.keyboard.press("Enter");
  await tabTo(page, dialog.getByRole("button", { name: "Remove address" }));
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(notice).toHaveText("Company models is not in the list any more.");
  await expect(listHeading).toBeFocused();
});
