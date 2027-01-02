// Steps with the threads pinned on the canvas (DS-11 to DS-13), for the design preview and the real editor.
import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";

import { newObjectId } from "../../src/lib/core/object-ids";
import { boxOf, card, header } from "../e2e/canvas-behavior-pages";
import { openDesignPreview } from "./design-preview-steps";
import { onlineShopId } from "./diagram-steps";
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
  await openDesignPreview(page, search);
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

/** Across a table's header, in pixels of the whole shop in view: right of a pin at the table's left. */
export const besidePin = 80;

/** Selects a table that has a pin at its left. */
export const selectTableBesidePin = (page: Page, tableId: string): Promise<void> =>
  header(page, tableId).click({ position: { x: besidePin, y: 2 } });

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

/** Starts a canvas thread through the API, in the online shop unless told, and answers its id. */
export async function startCanvasThreadThroughApi(
  request: APIRequestContext,
  text: string,
  anchor: { kind: "diagram" } | { kind: "table" | "group"; id: string },
  pin: { x: number; y: number },
  diagramId = onlineShopId,
): Promise<string> {
  const threadId = newObjectId();
  const started = await request.post(`/api/diagrams/${diagramId}/discussions`, {
    data: { thread_id: threadId, message_id: newObjectId(), anchor, pin, text },
  });
  expect(started.status()).toBe(201);
  return threadId;
}

export const bubbleButton = (page: Page, name: string): Locator =>
  bubble(page).getByRole("button", { name, exact: true });
export const bubbleReply = (page: Page): Locator =>
  bubble(page).getByRole("textbox", { name: "Reply" });
export const bubbleMessages = (page: Page): Locator =>
  bubble(page).locator("[data-discussion-message]");
export const bubbleMessage = (page: Page, text: string): Locator =>
  bubbleMessages(page).filter({ hasText: text });

/** The rows of the Threads tab, in the order of the list. */
export const threadRows = (page: Page): Locator =>
  threadsPanel(page).locator("[data-discussion-row]");
export const threadRow = (page: Page, text: string): Locator =>
  threadRows(page).filter({ hasText: text });

export async function openThreadsTab(page: Page): Promise<void> {
  await threadsTab(page).click();
  await expect(threadsPanel(page).locator("[data-discussion-list]")).toBeVisible();
  await expect(threadsPanel(page)).not.toContainText("Loading threads...");
}

/** Opens a thread in the Threads tab. */
export async function openThreadInTab(page: Page, text: string): Promise<void> {
  await threadRow(page, text).getByRole("button").click();
  await expect(threadsPanel(page).locator("[data-discussion-message]").first()).toBeVisible();
}

/** Opens a thread by its pin. */
export async function openPin(page: Page, name: string | RegExp): Promise<void> {
  await pinNamed(page, name).click();
  await expect(bubbleMessages(page).first()).toBeVisible();
}

/** The point of the pin is in the middle of the canvas. */
export async function expectPinInMiddle(page: Page, pin: Locator): Promise<void> {
  await expect
    .poll(async () => {
      const [pinBox, canvasBox] = [await boxOf(pin), await boxOf(canvas(page))];
      const across = pinBox.x + pinBox.width / 2 - (canvasBox.x + canvasBox.width / 2);
      const down = pinBox.y + pinBox.height - (canvasBox.y + canvasBox.height / 2);
      return Math.max(Math.abs(across), Math.abs(down));
    })
    .toBeLessThanOrEqual(2);
}

/** Where the point of a pin is on the screen. */
export async function pointOfPin(pin: Locator): Promise<{ x: number; y: number }> {
  const { x, y, width, height } = await boxOf(pin);
  return { x: x + width / 2, y: y + height };
}

/** From the corner of a table or a group to the point of the pin, in pixels. */
export async function distanceFrom(object: Locator, pin: Locator) {
  const [corner, point] = [await boxOf(object), await pointOfPin(pin)];
  return { x: point.x - corner.x, y: point.y - corner.y };
}

/** The pin is as far from the corner of its table or group as before. */
export async function expectStillOn(
  object: Locator,
  pin: Locator,
  distance: { x: number; y: number },
  where: string,
) {
  await expect
    .poll(
      async () => {
        const now = await distanceFrom(object, pin);
        return Math.max(Math.abs(now.x - distance.x), Math.abs(now.y - distance.y));
      },
      { message: where },
    )
    .toBeLessThanOrEqual(2);
}

/** The point of the pin is there, but for what is rounded. */
export async function expectPinAt(
  pin: Locator,
  place: { x: number; y: number },
  where: string,
): Promise<void> {
  await expect
    .poll(
      async () => {
        const { x, y } = await pointOfPin(pin);
        return Math.max(Math.abs(x - place.x), Math.abs(y - place.y));
      },
      { message: where },
    )
    .toBeLessThanOrEqual(2);
}

/** A press on a pin that is taken to a place, where the pointer stays down. */
export async function holdPinOver(
  page: Page,
  pin: Locator,
  place: { x: number; y: number },
): Promise<void> {
  const { x, y, width } = await boxOf(pin);
  await page.mouse.move(x + width / 2, y + 12);
  await page.mouse.down();
  await page.mouse.move(place.x, place.y, { steps: 6 });
}

export const threadMenuItem = (page: Page, name: string): Locator =>
  page.getByRole("menuitem", { name, exact: true });

/** The line over the canvas while a table or a group is chosen for a pin. */
export const connectingLine = (page: Page): Locator => page.locator("[data-choosing-line]");
