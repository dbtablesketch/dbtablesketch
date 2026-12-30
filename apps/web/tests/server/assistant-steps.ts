// Steps in the AI tab of the right panel, for the design preview and the real editor.
import type { Operation } from "@dbtablesketch/core-protocol";
import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";

import type { ChatMessage } from "../../src/lib/features/assistant/assistant-chat";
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

/** One of the four in a chat without messages (AI-02), by the beginning of its name. */
export const quickAction = (page: Page, label: string): Locator =>
  assistantPanel(page)
    .locator("[data-quick-actions]")
    .getByRole("button", { name: new RegExp(`^${label}`) });

/** Sends a message with Enter. */
export async function askAssistant(page: Page, message: string): Promise<void> {
  await assistantField(page).fill(message);
  await assistantField(page).press("Enter");
}

/**
 * The chat's messages, which scroll. It is busy while a kept chat is still being drawn. Not by its role:
 * that looks at every element of the panel each time, and with a long chat the page waits for seconds.
 */
export const messageArea = (page: Page): Locator =>
  page.locator('[data-assistant-panel] > [role="group"]');

/**
 * Waits until the whole kept chat is drawn. Without `toHaveAttribute`, which at every check that does not
 * hold yet makes a snapshot of all that is in the element: with a long chat the page is then busy with
 * little else.
 */
export const expectChatDrawn = (page: Page): Promise<void> =>
  expect
    .poll(() => messageArea(page).evaluate((area) => area.getAttribute("aria-busy")), {
      timeout: 60_000,
    })
    .toBe("false");

/**
 * Puts these messages in the place of the chat that this browser keeps, which there has to be. The page
 * shows them once it is loaded again.
 */
export async function replaceKeptChat(page: Page, messages: readonly ChatMessage[]): Promise<void> {
  await page.evaluate(async (newMessages) => {
    const answerOf = <Answer>(request: IDBRequest<Answer>) =>
      new Promise<Answer>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const database = await answerOf(indexedDB.open("dbtablesketch-assistant"));
    const chats = database.transaction("chats", "readwrite").objectStore("chats");
    const [chat] = await answerOf(chats.getAll());
    await answerOf(chats.put({ ...chat, messages: newMessages }));
    database.close();
  }, messages);
}

/** Waits until the browser keeps a chat with this text. */
export async function expectKeptChat(page: Page, text: string): Promise<void> {
  const readChats = () =>
    page.evaluate(
      () =>
        new Promise<string>((resolve, reject) => {
          const opening = indexedDB.open("dbtablesketch-assistant");
          opening.onerror = () => reject(opening.error);
          opening.onsuccess = () => {
            const database = opening.result;
            const reading = database.transaction("chats").objectStore("chats").getAll();
            reading.onerror = () => reject(reading.error);
            reading.onsuccess = () => {
              database.close();
              resolve(JSON.stringify(reading.result));
            };
          };
        }),
    );
  await expect.poll(readChats).toContain(text);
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

/** The turn of a model that reports these findings. */
export const reportFindings = (findings: readonly unknown[]): ModelTurn => ({
  tool: "report_findings",
  arguments: { findings },
});

/** The card of a finding, folded or open, by its title. */
export const findingCard = (page: Page, title: string): Locator =>
  assistantPanel(page)
    .locator("[data-finding]")
    .filter({ has: page.getByRole("button", { name: title, exact: true }) });
export const findingTitle = (page: Page, title: string): Locator =>
  findingCard(page, title).getByRole("button", { name: title, exact: true });
/** The badge of a table with findings. */
export const findingBadge = (page: Page, tableId: string): Locator =>
  page.locator(`[data-finding-badge="${tableId}"]`);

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
