// Steps with the threads pinned on the canvas (DS-11 to DS-13), for the design preview and the real editor.
import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";

import { newObjectId } from "../../src/lib/core/object-ids";
import { boxOf, card } from "../e2e/canvas-behavior-pages";
import { discussionsAddress } from "./discussion-steps";

export const canvas = (page: Page): Locator => page.getByRole("region", { name: "Diagram canvas" });
export const pins = (page: Page): Locator => page.locator("[data-thread-pin]:not([inert] *)");
/** By a part of its name, "Thread by Raihan on the canvas, 1 reply, unread". */
export const pinNamed = (page: Page, name: string | RegExp): Locator =>
  canvas(page).getByRole("button", { name });
/** The pin of a thread that is not stored yet. */
export const newPin = (page: Page): Locator => page.locator("[data-new-thread-pin]");
/** Where Enter would put a pin (DS-11.5). */
export const aimedPin = (page: Page): Locator => page.locator("[data-aimed-thread-pin]");
export const bubble = (page: Page): Locator => page.locator("[data-thread-bubble]");
export const newThreadField = (page: Page): Locator =>
  bubble(page).getByRole("textbox", { name: "Message" });
export const threadTool = (page: Page): Locator =>
  page.getByRole("toolbar", { name: "Canvas tools" }).getByRole("button", { name: "Thread" });
export const selectTool = (page: Page): Locator =>
  page.getByRole("toolbar", { name: "Canvas controls" }).getByRole("button", { name: "Select" });

export const rightPanel = (page: Page): Locator =>
  page.getByRole("complementary", { name: "Right panel" });
/** Its name goes on with the number of unread threads. */
export const threadsTab = (page: Page): Locator =>
  rightPanel(page).getByRole("tab", { name: /^Threads/ });
export const threadsPanel = (page: Page): Locator =>
  rightPanel(page).getByRole("tabpanel", { name: /^Threads/ });

export async function openThreadsPreview(page: Page, search = "?show=threads"): Promise<void> {
  await page.goto(`/draw/d/online-shop${search}`);
  await expect(card(page, "orders")).toBeVisible();
  await expect(pins(page).first()).toBeVisible();
}

/** The bubble is whole inside the canvas, close to its pin and not over it. */
export async function expectBubbleBesidePin(page: Page, pin: Locator, where: string) {
  const [bubbleBox, pinBox, canvasBox] = [
    await boxOf(bubble(page)),
    await boxOf(pin),
    await boxOf(canvas(page)),
  ];
  // A pixel for what is rounded.
  expect(bubbleBox.x, where).toBeGreaterThanOrEqual(canvasBox.x - 1);
  expect(bubbleBox.y, where).toBeGreaterThanOrEqual(canvasBox.y - 1);
  expect(bubbleBox.x + bubbleBox.width, where).toBeLessThanOrEqual(
    canvasBox.x + canvasBox.width + 1,
  );
  expect(bubbleBox.y + bubbleBox.height, where).toBeLessThanOrEqual(
    canvasBox.y + canvasBox.height + 1,
  );
  const distanceAcross = Math.max(
    pinBox.x - (bubbleBox.x + bubbleBox.width),
    bubbleBox.x - (pinBox.x + pinBox.width),
  );
  const distanceDown = Math.max(
    pinBox.y - (bubbleBox.y + bubbleBox.height),
    bubbleBox.y - (pinBox.y + pinBox.height),
  );
  const distance = Math.max(distanceAcross, distanceDown);
  expect(distance, where).toBeGreaterThan(0);
  expect(distance, where).toBeLessThan(12);
}

export type StoredCanvasThread = {
  id: string;
  anchor: { kind: string; id?: string };
  pin: { x: number; y: number };
};

/** The canvas threads of the online shop as the server has them, the first started first. */
export async function storedCanvasThreads(
  request: APIRequestContext,
): Promise<StoredCanvasThread[]> {
  const answer = await request.get(`${discussionsAddress}/summary`);
  expect(answer.status()).toBe(200);
  return ((await answer.json()) as { canvas_threads: StoredCanvasThread[] }).canvas_threads;
}

/** Starts a canvas thread in the online shop through the API, and answers its id. */
export async function startCanvasThreadThroughApi(
  request: APIRequestContext,
  text: string,
  anchor: { kind: "diagram" } | { kind: "table" | "group"; id: string },
  pin: { x: number; y: number },
): Promise<string> {
  const threadId = newObjectId();
  const started = await request.post(discussionsAddress, {
    data: { thread_id: threadId, message_id: newObjectId(), anchor, pin, text },
  });
  expect(started.status()).toBe(201);
  return threadId;
}
