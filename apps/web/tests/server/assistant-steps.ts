// Steps in the AI tab of the right panel, for the design preview and the real editor.
import { expect, type Locator, type Page } from "@playwright/test";

import { rightPanel } from "./discussion-steps";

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
