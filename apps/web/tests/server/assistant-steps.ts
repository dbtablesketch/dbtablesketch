// Steps in the AI tab of the right panel, for the design preview and the real editor.
import type { Operation } from "@dbtablesketch/core-protocol";
import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";

import { paletteOptions, searchInPalette } from "../e2e/switch-diagram-pages";
import { rightPanel } from "./discussion-steps";
import type { ModelTurn, ProviderKind } from "./fake-assistant-provider";

export const assistantTab = (page: Page): Locator =>
  rightPanel(page).getByRole("tab", { name: "AI", exact: true });
export const assistantPanel = (page: Page): Locator => page.locator("[data-assistant-panel]");
export const assistantField = (page: Page): Locator =>
  assistantPanel(page).getByRole("textbox", { name: "Message" });
export const assistantButton = (page: Page, name: string): Locator =>
  assistantPanel(page).getByRole("button", { name, exact: true });
export const chatMessages = (page: Page): Locator =>
  assistantPanel(page).locator("[data-chat-message]");
export const lastAnswer = (page: Page): Locator =>
  assistantPanel(page).locator('[data-chat-message="assistant"]').last();
export const announcement = (page: Page): Locator =>
  assistantPanel(page).locator("[data-assistant-announcement]");

/** Opens the design preview at one of the made-up chats (`fake-chats.ts`). */
export async function openAssistantPreview(page: Page, viewName = "assistant"): Promise<void> {
  await page.goto(`/draw/d/online-shop?show=${viewName}`);
  await expect(assistantPanel(page)).toBeVisible();
}

/** The admin connects a provider and turns the assistant on, or changes that. `admin` is signed in. */
export async function setAssistant(
  admin: APIRequestContext,
  settings:
    | { address: string; kind?: ProviderKind }
    | { enabled: boolean }
    | { messages_per_day: number | null },
): Promise<void> {
  const answer = await admin.put("/api/instance/assistant", {
    data:
      "address" in settings
        ? {
            enabled: true,
            kind: settings.kind ?? "openai_compatible",
            address: settings.address,
            model: "example-model",
          }
        : settings,
  });
  expect(answer.status()).toBe(200);
}

export const aiMenuButton = (page: Page): Locator =>
  page.getByRole("banner").getByRole("button", { name: "AI", exact: true });

/** Opens the AI button's menu and gives its items. */
export async function openAiMenu(page: Page): Promise<Locator> {
  await aiMenuButton(page).click();
  const items = page.getByRole("menu").getByRole("menuitem");
  await expect(items.first()).toBeVisible();
  return items;
}

/** Opens the tab in the editor and agrees to where the messages go. */
export async function openAgreedAssistant(page: Page): Promise<void> {
  await assistantTab(page).click();
  await assistantButton(page, "Continue").click();
  await expect(assistantField(page)).toBeFocused();
}

/** Sends a message with Enter. */
export async function askAssistant(page: Page, message: string): Promise<void> {
  await assistantField(page).fill(message);
  await assistantField(page).press("Enter");
}

/** Follows whether a script with the panel's code came to the page. Call it before the page opens. */
export function followPanelCode(page: Page): () => Promise<boolean> {
  const scripts: Promise<string>[] = [];
  page.on("response", (response) => {
    if (new URL(response.url()).pathname.endsWith(".js")) {
      scripts.push(response.text().catch(() => ""));
    }
  });
  return async () =>
    (await Promise.all(scripts)).some((script) => script.includes("data-assistant-panel"));
}

/** Nothing in the editor says that there is an assistant: no tab, menu item or palette entry. */
export async function expectNoAssistant(page: Page): Promise<void> {
  const words = page.getByText(/assistant/i);
  await expect(assistantTab(page)).toHaveCount(0);
  await expect(assistantPanel(page)).toHaveCount(0);
  await expect(words).toHaveCount(0);

  await expect(await openAiMenu(page)).toHaveCount(2);
  await expect(words).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);

  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "View" })
    .click();
  await expect(page.getByRole("menu")).toBeVisible();
  await expect(words).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);

  await searchInPalette(page, "assistant");
  await expect(paletteOptions(page)).toHaveCount(0);
  await page.keyboard.press("Escape");
}

/** Above the review of what the assistant suggests. */
export const suggestionReviewTitle = "Changes the assistant suggests";

export const viewChanges = (page: Page) =>
  lastAnswer(page).getByRole("button", { name: "View changes", exact: true });

/** The turn of a model that suggests these operations. */
export const suggest = (ops: readonly unknown[]): ModelTurn => ({
  tool: "suggest_changes",
  arguments: { version: 1, ops },
});

/** For the online shop: adds a table, renames a column of users and deletes the coupons. */
export const wishlistOperations: Operation[] = [
  {
    op: "table.add",
    table: {
      id: "new_wishlists",
      name: "wishlists",
      columns: [
        {
          id: "new_wishlists_id",
          name: "id",
          type: { name: "uuid", params: [], array_dims: 0 },
          primary_key: true,
        },
      ],
    },
  },
  { op: "column.update", id: "users.email", set: { name: "email_address" } },
  { op: "table.delete", id: "coupons" },
];
