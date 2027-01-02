// Steps in the Discussions tab of the right panel, for the design preview and the real editor.
import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";

import { AxeBuilder } from "../e2e/axe-builder";
import { newObjectId } from "../../src/lib/core/object-ids";
import { onlineShopId } from "./diagram-steps";

export const rightPanel = (page: Page): Locator =>
  page.getByRole("complementary", { name: "Right panel" });
/** Its name goes on with the number of unread discussions. */
export const discussionsTab = (page: Page): Locator =>
  rightPanel(page).getByRole("tab", { name: /^Discussions/ });
export const discussionsPanel = (page: Page): Locator =>
  rightPanel(page).getByRole("tabpanel", { name: /^Discussions/ });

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

/** Opens the menu of the open discussion and answers what it offers. */
export async function choicesForDiscussion(page: Page): Promise<string[]> {
  await panelButton(page, "Discussion actions").click();
  const choices = page.getByRole("menuitem");
  await expect(choices.first()).toBeVisible();
  const names = (await choices.allTextContents()).map((name) => name.trim());
  await page.keyboard.press("Escape");
  await expect(choices).toHaveCount(0);
  return names;
}

export async function chooseForDiscussion(
  page: Page,
  choice: "Attach to another object" | "Detach" | "Delete discussion",
): Promise<void> {
  await panelButton(page, "Discussion actions").click();
  await page.getByRole("menuitem", { name: choice }).click();
}

export async function expectNoAxeViolationsInPanel(page: Page, where: string): Promise<void> {
  const { violations } = await new AxeBuilder({ page })
    .include('[data-editor-region="right-panel"]')
    .analyze();
  expect(violations, `${where}: ${JSON.stringify(violations, null, 2)}`).toEqual([]);
}

/** Text that was typed and has no field any more, with Copy text. */
export const unsentText = (page: Page): Locator =>
  discussionsPanel(page).locator("[data-unsent-text]");

export const discussionsAddress = `/api/diagrams/${onlineShopId}/discussions`;

type ApiAnchor = { kind: "diagram" } | { kind: "table" | "group" | "note"; id: string };

/** Starts a discussion through the API, of the online shop unless told, and answers its id. */
export async function startDiscussionThroughApi(
  request: APIRequestContext,
  text: string,
  anchor: ApiAnchor = { kind: "diagram" },
  diagramId = onlineShopId,
): Promise<string> {
  const threadId = newObjectId();
  const started = await request.post(`/api/diagrams/${diagramId}/discussions`, {
    data: { thread_id: threadId, message_id: newObjectId(), anchor, text },
  });
  expect(started.status()).toBe(201);
  return threadId;
}

export async function answerThroughApi(
  request: APIRequestContext,
  threadId: string,
  text: string,
): Promise<void> {
  const answered = await request.post(`${discussionsAddress}/${threadId}/messages`, {
    data: { message_id: newObjectId(), text },
  });
  expect(answered.status()).toBe(201);
}

/** Resolves a discussion through the API. */
export async function resolveThroughApi(
  request: APIRequestContext,
  threadId: string,
): Promise<void> {
  const resolved = await request.put(`${discussionsAddress}/${threadId}/status`, {
    data: { status: "resolved" },
  });
  expect(resolved.status()).toBe(200);
}

/** Attaches a discussion to another object through the API. */
export async function attachThroughApi(
  request: APIRequestContext,
  threadId: string,
  anchor: ApiAnchor,
): Promise<void> {
  const attached = await request.put(`${discussionsAddress}/${threadId}/anchor`, {
    data: { anchor },
  });
  expect(attached.status()).toBe(200);
}

/** The texts of a discussion as the server has them, null for a deleted first message. */
export async function storedTexts(
  request: APIRequestContext,
  threadId: string,
): Promise<(string | null)[]> {
  const answer = await request.get(`${discussionsAddress}/${threadId}`);
  expect(answer.status()).toBe(200);
  const { messages } = (await answer.json()) as { messages: { text: string | null }[] };
  return messages.map(({ text }) => text);
}

/** Whether a discussion is open or resolved, as the server has it. */
export async function storedStatus(request: APIRequestContext, threadId: string): Promise<string> {
  const answer = await request.get(`${discussionsAddress}/${threadId}`);
  expect(answer.status()).toBe(200);
  return ((await answer.json()) as { status: string }).status;
}

/** The tab of the list with the open or the resolved discussions. */
export const listTab = (page: Page, name: "Open" | "Resolved"): Locator =>
  discussionsPanel(page).getByRole("tab", { name, exact: true });

/** The ids of the open discussions as the server has them. */
export async function storedDiscussionIds(request: APIRequestContext): Promise<string[]> {
  const answer = await request.get(`${discussionsAddress}?status=open`);
  expect(answer.status()).toBe(200);
  const { threads } = (await answer.json()) as { threads: { id: string }[] };
  return threads.map(({ id }) => id);
}

/** Opens the tab in the editor and waits for the list. */
export async function openDiscussionsTab(page: Page): Promise<void> {
  await discussionsTab(page).click();
  await expect(discussionsPanel(page).locator("[data-discussion-list]")).toBeVisible();
  await expect(discussionsPanel(page)).not.toContainText("Loading discussions...");
}

/** Answers yes to the question before something is deleted. */
export async function confirmDeleting(page: Page, what: "message" | "discussion"): Promise<void> {
  const dialog = page.getByRole("dialog", { name: `Delete this ${what}?` });
  await expect(dialog).toContainText("This cannot be undone.");
  await dialog.getByRole("button", { name: "Delete" }).click();
  await expect(dialog).toHaveCount(0);
}

/** Starts so many discussions through the API, spread evenly over the tables of a diagram. */
export async function startDiscussionsOnTables(
  request: APIRequestContext,
  diagramId: string,
  diagramText: string,
  discussionCount: number,
): Promise<void> {
  const { schema } = JSON.parse(diagramText) as { schema: { tables: { id: string }[] } };
  for (let number = 0; number < discussionCount; number += 1) {
    const position = Math.floor((number * schema.tables.length) / discussionCount);
    const anchor = { kind: "table", id: schema.tables[position]!.id } as const;
    await startDiscussionThroughApi(request, `Question ${number + 1}`, anchor, diagramId);
  }
}
