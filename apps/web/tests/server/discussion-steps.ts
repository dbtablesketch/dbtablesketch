// Steps in the Discussions tab of the right panel, for the design preview and the real editor.
import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page } from "@playwright/test";

export const rightPanel = (page: Page): Locator =>
  page.getByRole("complementary", { name: "Right panel" });
export const discussionsTab = (page: Page): Locator =>
  rightPanel(page).getByRole("tab", { name: "Discussions", exact: true });
export const discussionsPanel = (page: Page): Locator =>
  rightPanel(page).getByRole("tabpanel", { name: "Discussions", exact: true });

/** The rows of the list, in its order. */
export const discussionRows = (page: Page): Locator =>
  discussionsPanel(page).locator("[data-discussion-row]");
export const discussionRow = (page: Page, text: string): Locator =>
  discussionRows(page).filter({ hasText: text });

export const messagesShown = (page: Page): Locator =>
  discussionsPanel(page).locator("[data-discussion-message]");
export const messageShown = (page: Page, text: string): Locator =>
  messagesShown(page).filter({ hasText: text });

export const answerField = (page: Page): Locator =>
  discussionsPanel(page).getByRole("textbox", { name: "Reply" });
export const newDiscussionField = (page: Page): Locator =>
  discussionsPanel(page).getByRole("textbox", { name: "Message" });
/** What the panel says a discussion is about. */
export const discussedObject = (page: Page): Locator =>
  discussionsPanel(page).locator("[data-discussed-object]");
export const panelButton = (page: Page, name: string): Locator =>
  discussionsPanel(page).getByRole("button", { name, exact: true });

export async function openDiscussion(page: Page, text: string): Promise<void> {
  await discussionRow(page, text).getByRole("button").click();
  await expect(panelButton(page, "Back")).toBeVisible();
  await expect(messagesShown(page).first()).toBeVisible();
}

export async function goBackToList(page: Page): Promise<void> {
  await panelButton(page, "Back").click();
  await expect(discussionRows(page).first()).toBeVisible();
}

/** Opens the menu of a message and chooses in it. */
export async function chooseInMessageMenu(
  page: Page,
  text: string,
  choice: "Change" | "Delete",
): Promise<void> {
  await messageShown(page, text)
    .getByRole("button", { name: /^Actions for the message of / })
    .click();
  await page.getByRole("menuitem", { name: choice }).click();
}

export async function expectNoAxeViolationsInPanel(page: Page, where: string): Promise<void> {
  const { violations } = await new AxeBuilder({ page })
    .include('[data-editor-region="right-panel"]')
    .analyze();
  expect(violations, `${where}: ${JSON.stringify(violations, null, 2)}`).toEqual([]);
}
