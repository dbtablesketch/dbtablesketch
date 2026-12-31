// The four quick actions (AI-02), against the real binary and a provider inside the test: in a chat
// without messages, as commands with the panel closed and before the consent, and about the selected
// tables. The preview has the same ones.
import { readFileSync } from "node:fs";

import type { Page } from "@playwright/test";

import { clickHeader } from "../e2e/canvas-behavior-pages";
import { paletteOptions, searchInPalette } from "../e2e/switch-diagram-pages";
import { setUpThroughApi } from "./account-steps";
import {
  assistantButton,
  assistantField,
  assistantPanel,
  assistantTab,
  chatMessages,
  lastAnswer,
  openAgreedAssistant,
  openAiMenu,
  openAssistantPreview,
  quickAction,
  setAssistant,
} from "./assistant-steps";
import { openOnlineShop, storeOnlineShop } from "./diagram-steps";
import { rightPanel } from "./discussion-steps";
import { startFakeAssistantProvider, type FakeAssistantProvider } from "./fake-assistant-provider";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const actionLabels = ["Generate schema", "Review schema", "Explain schema", "Add tables"];
const noTables = "The diagram has no tables yet.";

let provider: FakeAssistantProvider;

test.beforeEach(async ({ page }) => {
  provider = await startFakeAssistantProvider("openai_compatible", () => ({ text: "It sells." }));
  await page.emulateMedia({ reducedMotion: "reduce" });
});
test.afterEach(() => provider.close());

async function openShopWithAssistant(page: Page): Promise<void> {
  await storeOnlineShop(page);
  await setAssistant(page.request, provider);
  await openOnlineShop(page);
  await expect(assistantTab(page)).toBeVisible();
}

/** Opens a stored diagram without tables. */
async function openEmptyDiagram(page: Page): Promise<void> {
  await setUpThroughApi(page.request);
  await setAssistant(page.request, provider);
  const emptyFile = JSON.parse(
    readFileSync(
      new URL("../../../../packages/file-format/fixtures/valid/empty.dbts.json", import.meta.url),
      "utf8",
    ),
  ) as object;
  const created = await page.request.post("/api/diagrams", {
    data: { ...emptyFile, name: "Nothing yet" },
  });
  expect(created.status()).toBe(201);
  const { id: diagramId } = (await created.json()) as { id: string };
  await page.goto(`/d/${diagramId}`);
  await expect(page.getByTestId("editor-title")).toHaveText("Nothing yet");
}

/** Runs the command from the palette, where it is the only one with this name. */
async function runFromPalette(page: Page, label: string): Promise<void> {
  await searchInPalette(page, `${label} with the assistant`);
  await expect(paletteOptions(page)).toHaveCount(1);
  await page.keyboard.press("Enter");
}

const lastRequest = () => provider.requests.at(-1)?.bodyText ?? "";

for (const side of ["preview", "editor"] as const) {
  test(`AI-02.1 Review and Explain send at once, Generate and Add begin a sentence (${side})`, async ({
    page,
  }) => {
    const openEmptyChat = async () => {
      if (side === "preview") {
        await openAssistantPreview(page, "assistant-empty");
      } else {
        await openOnlineShop(page);
        await assistantTab(page).click();
        await expect(assistantField(page)).toBeVisible();
      }
    };
    if (side === "preview") {
      await setUpThroughApi(page.request);
    } else {
      await openShopWithAssistant(page);
      await openAgreedAssistant(page);
    }
    await openEmptyChat();
    for (const label of actionLabels) {
      await expect(quickAction(page, label)).toBeEnabled();
    }

    await quickAction(page, "Generate schema").click();
    await expect(assistantField(page)).toBeFocused();
    await expect(assistantField(page)).toHaveValue("Make a schema for ");
    await page.keyboard.type("a clinic");
    await expect(assistantField(page)).toHaveValue("Make a schema for a clinic");
    await assistantField(page).fill("");
    await quickAction(page, "Add tables").press("Enter");
    await expect(assistantField(page)).toBeFocused();
    await expect(assistantField(page)).toHaveValue("Add tables for ");
    await expect(chatMessages(page)).toHaveCount(0);
    expect(provider.requests).toHaveLength(0);

    await assistantField(page).fill("");
    await quickAction(page, "Review schema").click();
    await expect(chatMessages(page).first()).toContainText("Review this schema.");
    await expect(lastAnswer(page)).toBeVisible();
    if (side === "editor") {
      // AI-04.1: only a review has the counts and the issues.
      await expect.poll(lastRequest).toContain("The person asks for a review.");
    }
    await expect(assistantField(page)).toBeFocused();
    await expect(quickAction(page, "Review schema")).toHaveCount(0);

    await assistantButton(page, "New chat").click();
    await quickAction(page, "Explain schema").click();
    await expect(chatMessages(page).first()).toContainText("Explain this schema.");
    if (side === "editor") {
      await expect(lastAnswer(page)).toContainText("It sells.");
      expect(lastRequest()).toContain("Explain this schema.");
      expect(lastRequest()).not.toContain("The person has selected these tables");
      expect(lastRequest()).not.toContain("The person asks for a review.");
    }
  });
}

test("AI-02.1 on a diagram without tables only Generate schema can be chosen, in the panel, the AI menu and the palette", async ({
  page,
}) => {
  await openEmptyDiagram(page);
  await openAgreedAssistant(page);
  await expect(quickAction(page, "Generate schema")).toBeEnabled();
  for (const label of actionLabels.slice(1)) {
    await expect(quickAction(page, label)).toBeDisabled();
    await expect(quickAction(page, label)).toHaveAccessibleDescription(noTables);
  }

  const items = await openAiMenu(page);
  await expect(items.filter({ hasText: "Generate schema" })).toBeEnabled();
  for (const label of actionLabels.slice(1)) {
    await expect(items.filter({ hasText: label })).toBeDisabled();
    await expect(items.filter({ hasText: label })).toContainText(noTables);
  }
  // The arrow keys stop at those too, so the reason is read without a mouse, and Enter does nothing.
  for (const label of ["Ask the assistant", ...actionLabels]) {
    await page.keyboard.press("ArrowDown");
    await expect(page.locator(":focus")).toContainText(label);
  }
  await expect(page.locator(":focus")).toContainText(noTables);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);

  await searchInPalette(page, "review schema with");
  await expect(paletteOptions(page)).toHaveCount(1);
  await expect(paletteOptions(page)).toHaveAttribute("aria-disabled", "true");
  await expect(paletteOptions(page)).toContainText(noTables);
  await page.keyboard.press("Enter");
  await expect(paletteOptions(page)).toHaveCount(1);
  await page.keyboard.press("Escape");
  expect(provider.requests).toHaveLength(0);

  await runFromPalette(page, "Generate schema");
  await expect(assistantField(page)).toHaveValue("Make a schema for ");
});

test("AI-02.2 a command opens the closed panel, and sends once and only after Continue", async ({
  page,
}) => {
  await openShopWithAssistant(page);
  await runFromPalette(page, "Review schema");
  await expect(assistantPanel(page).locator("[data-assistant-consent]")).toContainText(
    `Your messages go to ${provider.host}`,
  );
  await expect(assistantPanel(page).locator("[data-waiting-message]")).toContainText(
    "Review this schema.",
  );
  await expect(chatMessages(page)).toHaveCount(0);
  expect(provider.requests).toHaveLength(0);

  await assistantButton(page, "Continue").click();
  await expect(lastAnswer(page)).toContainText("It sells.");
  await expect(assistantField(page)).toBeFocused();
  expect(provider.requests).toHaveLength(1);

  // The tab made anew does not do it again.
  await rightPanel(page).getByRole("tab", { name: "History" }).click();
  await assistantTab(page).click();
  await expect(chatMessages(page)).toHaveCount(2);

  await page.reload();
  await rightPanel(page).getByRole("button", { name: "Close the right panel" }).click();
  await expect(rightPanel(page)).toHaveCount(0);
  await (await openAiMenu(page)).filter({ hasText: "Add tables" }).click();
  await expect(assistantField(page)).toBeFocused();
  await expect(assistantField(page)).toHaveValue("Add tables for ");
  expect(provider.requests).toHaveLength(1);
});

test("AI-02.2 what waits for Continue is dropped when the tab is left", async ({ page }) => {
  await openShopWithAssistant(page);
  await runFromPalette(page, "Explain schema");
  await expect(assistantPanel(page).locator("[data-waiting-message]")).toBeVisible();
  await rightPanel(page).getByRole("tab", { name: "History" }).click();
  await openAgreedAssistant(page);
  await expect(chatMessages(page)).toHaveCount(0);
  expect(provider.requests).toHaveLength(0);
});

test("AI-02.3 with tables selected Review and Explain are about those, and the request names them with the whole schema", async ({
  page,
}) => {
  await openShopWithAssistant(page);
  await openAgreedAssistant(page);
  await clickHeader(page, "users");
  await expect(quickAction(page, "Review 1 table")).toBeVisible();
  await clickHeader(page, "orders", ["Shift"]);
  await expect(quickAction(page, "Review 2 tables")).toBeVisible();
  await expect(quickAction(page, "Generate schema")).toBeVisible();
  await expect(quickAction(page, "Add tables")).toBeVisible();

  await quickAction(page, "Explain 2 tables").click();
  await expect(chatMessages(page).first()).toContainText("Explain the 2 selected tables.");
  await expect(lastAnswer(page)).toContainText("It sells.");
  const [, selection] = lastRequest().split("The person has selected these tables:");
  expect(selection).toContain("users");
  expect(selection).toContain("orders");
  expect(selection).not.toContain("coupons");
  // The rest of the schema is there too.
  expect(lastRequest()).toContain("coupons");
});
