// The assistant in the editor (AI-01.6, AI-01.7), against the real binary and a provider inside the test:
// what opens it, the consent, and an answer that shows while the provider still writes it.
import type { Page } from "@playwright/test";

import { header } from "../e2e/canvas-behavior-pages";
import { paletteOptions, searchInPalette } from "../e2e/switch-diagram-pages";
import {
  aiMenuButton,
  announcement,
  askAssistant,
  assistantButton,
  assistantField,
  assistantPanel,
  assistantTab,
  chatMessages,
  followPanelCode,
  lastAnswer,
  openAgreedAssistant,
  openAiMenu,
  setAssistant,
} from "./assistant-steps";
import { openOnlineShopFromServer } from "./diagram-steps";
import { expectNoAxeViolationsInPanel, rightPanel } from "./discussion-steps";
import { startFakeAssistantProvider, type FakeAssistantProvider } from "./fake-assistant-provider";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const consent = (page: Page) => assistantPanel(page).locator("[data-assistant-consent]");

/** The online shop open for an admin whose assistant answers each question with these words. */
async function openWithAssistant(page: Page, words: string): Promise<FakeAssistantProvider> {
  const provider = await startFakeAssistantProvider("openai_compatible", () => ({ text: words }));
  await openOnlineShopFromServer(page);
  await setAssistant(page.request, provider);
  await page.reload();
  await expect(assistantTab(page)).toBeVisible();
  return provider;
}

test("AI-01.6 nothing is sent before Continue, which this browser remembers for the account and the host", async ({
  page,
}) => {
  const provider = await openWithAssistant(page, "Eight tables.");
  try {
    await assistantTab(page).click();
    await expect(consent(page)).toContainText(`Your messages go to ${provider.host}`);
    await expect(consent(page)).toContainText("with the model example-model");
    await expect(consent(page)).toContainText("the messages of this chat");
    await expect(consent(page)).toContainText("tables, relationships, enums, groups and notes");
    await expect(consent(page)).toContainText("the issues of the diagram and how its names are");
    await expect(assistantField(page)).toHaveCount(0);
    expect(provider.requests).toHaveLength(0);

    await assistantButton(page, "Continue").click();
    await expect(assistantField(page)).toBeFocused();
    expect(provider.requests).toHaveLength(0);

    await page.reload();
    await expect(assistantField(page)).toBeVisible();
    await expect(consent(page)).toHaveCount(0);
  } finally {
    await provider.close();
  }
});

test("AI-01.6 another provider is agreed to again: nothing goes to it before, and the message is kept", async ({
  page,
}) => {
  const provider = await openWithAssistant(page, "From the first.");
  const newProvider = await startFakeAssistantProvider("anthropic", () => ({
    text: "From the second.",
  }));
  try {
    await openAgreedAssistant(page);
    await setAssistant(page.request, { address: newProvider.address, kind: "anthropic" });

    await askAssistant(page, "What is in orders?");
    await expect(consent(page)).toContainText(`Your messages now go to ${newProvider.host}`);
    await expect(chatMessages(page)).toHaveCount(0);
    expect(provider.requests).toHaveLength(0);
    expect(newProvider.requests).toHaveLength(0);

    await assistantButton(page, "Continue").click();
    await expect(assistantField(page)).toHaveValue("What is in orders?");
    await assistantField(page).press("Enter");
    await expect(lastAnswer(page)).toContainText("From the second.");
    expect(provider.requests).toHaveLength(0);
    expect(newProvider.requests).toHaveLength(1);
  } finally {
    await Promise.all([provider.close(), newProvider.close()]);
  }
});

for (const kind of ["openai_compatible", "anthropic"] as const) {
  test(`AI-01.7 an answer shows while the provider still writes it, and its beginning and end are told (${kind})`, async ({
    page,
  }) => {
    let release = () => {};
    const whenReleased = new Promise<void>((resolve) => (release = resolve));
    const provider = await startFakeAssistantProvider(kind, () => ({
      text: "The shop has ",
      heldBack: { text: "eight tables.", whenReleased },
    }));
    try {
      await openOnlineShopFromServer(page);
      await setAssistant(page.request, { address: provider.address, kind });
      await page.reload();
      await openAgreedAssistant(page);
      await askAssistant(page, "How many tables are there?");

      await expect(lastAnswer(page)).toContainText("The shop has");
      await expect(lastAnswer(page)).not.toContainText("eight tables.");
      await expect(announcement(page)).toHaveText("The assistant is answering.");
      await expect(assistantButton(page, "Stop")).toBeVisible();

      release();
      await expect(lastAnswer(page)).toContainText("The shop has eight tables.");
      await expect(announcement(page)).toHaveText("The answer is finished.");
      await expect(assistantButton(page, "Send")).toBeVisible();
      expect(provider.requests[0]?.bodyText).toContain("How many tables are there?");
    } finally {
      release();
      await provider.close();
    }
  });
}

test("AI-01.7 a screen reader hears that the answer failed, also with an older one above it", async ({
  page,
}) => {
  let isRefusing = false;
  const provider = await startFakeAssistantProvider("openai_compatible", () =>
    isRefusing ? { status: 401, code: "invalid_api_key" } : { text: "Eight tables." },
  );
  try {
    await openOnlineShopFromServer(page);
    await setAssistant(page.request, provider);
    await page.reload();
    await openAgreedAssistant(page);
    await askAssistant(page, "How many tables are there?");
    await expect(announcement(page)).toHaveText("The answer is finished.");

    isRefusing = true;
    await askAssistant(page, "And columns?");
    await expect(announcement(page)).toHaveText("The answer failed.");
    await expect(assistantPanel(page).getByRole("alert")).toContainText(
      "refused the key of this instance",
    );
    await expect(assistantField(page)).toHaveValue("And columns?");
    await expect(chatMessages(page)).toHaveCount(2);
  } finally {
    await provider.close();
  }
});

test("AI-01.7 the panel's code comes only when the panel is opened, by the first item of the AI menu", async ({
  page,
}) => {
  const hasPanelCode = followPanelCode(page);
  const provider = await openWithAssistant(page, "Eight tables.");
  try {
    expect(await hasPanelCode()).toBe(false);
    const items = await openAiMenu(page);
    await expect(items).toHaveCount(7);
    await expect(items.first()).toContainText(/^Ask the assistant/);
    await items.first().click();
    // The heading and not Continue, so no key agrees by accident.
    await expect(consent(page).getByRole("heading")).toBeFocused();
    await expect(assistantTab(page)).toHaveAttribute("aria-selected", "true");
    expect(await hasPanelCode()).toBe(true);

    await assistantButton(page, "Continue").click();
    await rightPanel(page).getByRole("tab", { name: "History" }).click();
    await (await openAiMenu(page)).first().click();
    await expect(assistantField(page)).toBeFocused();
  } finally {
    await provider.close();
  }
});

test("AI-01.7 the command palette and View open the panel, also on a phone, where the bar has no AI button", async ({
  page,
}) => {
  const provider = await openWithAssistant(page, "Eight tables.");
  try {
    await openAgreedAssistant(page);
    const viewItem = page.getByRole("menuitemcheckbox", { name: "Assistant" });
    const openView = () =>
      page.getByRole("navigation", { name: "Menu" }).getByRole("button", { name: "View" }).click();
    await openView();
    await expect(viewItem).toBeChecked();
    await viewItem.click();
    await expect(rightPanel(page)).toHaveCount(0);

    await searchInPalette(page, "ask the assistant");
    await expect(paletteOptions(page)).toHaveCount(1);
    await page.keyboard.press("Enter");
    await expect(assistantField(page)).toBeFocused();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await expect(aiMenuButton(page)).toBeHidden();
    await expect(assistantPanel(page)).toHaveCount(0);
    await openView();
    await viewItem.click();
    await expect(assistantField(page)).toBeVisible();
  } finally {
    await provider.close();
  }
});

test("AI-01.7 the panel works by keyboard alone, and axe finds nothing in both themes", async ({
  page,
}) => {
  const provider = await openWithAssistant(page, "`orders` has one row for each order.");
  try {
    await aiMenuButton(page).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menuitem", { name: /^Ask the assistant/ })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(consent(page).getByRole("heading")).toBeFocused();
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await expectNoAxeViolationsInPanel(page, `the consent, ${colorScheme}`);
    }

    await page.keyboard.press("Tab");
    await expect(assistantButton(page, "Continue")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(assistantField(page)).toBeFocused();
    await page.keyboard.type("What is in orders?");
    await page.keyboard.press("Enter");
    await expect(lastAnswer(page)).toContainText("has one row for each order.");
    await expect(assistantField(page)).toBeFocused();
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await expectNoAxeViolationsInPanel(page, `an answer, ${colorScheme}`);
    }

    // The name of a table is a button, which brings the table to the canvas.
    const tableButton = lastAnswer(page).getByRole("button", { name: /orders/ });
    await tableButton.focus();
    await page.keyboard.press("Enter");
    await expect(header(page, "orders")).toBeInViewport();
  } finally {
    await provider.close();
  }
});
