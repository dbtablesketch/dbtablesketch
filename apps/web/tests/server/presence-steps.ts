// Shared steps of the tests of who else is here (RT-02) on the server build: the online shop open for
// several people, what a page shows of the others, and places in the diagram.
import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { boxOf, card, header } from "../e2e/canvas-behavior-pages";
import { codeText } from "../e2e/code-mode-pages";
import { shareShopWithMember, type Level } from "./access-steps";
import { onlineShopId, openOnlineShop } from "./diagram-steps";
import { makeGuest } from "./guest-steps";
import { openShopForAdmin } from "./live-steps";
import { openVisitorPage } from "./sharing-steps";
import { cleo, signUpInPage } from "./team-steps";

export const wideScreen = { width: 1600, height: 1000 };

export type SeveralPeople = {
  page: Page;
  request: APIRequestContext;
  browser: Browser;
  server: { origin: string };
};

/** The page as the member with this level, and the admin's page, both with the shop open. */
export async function openForMemberAndAdmin(
  { page, request, browser, server }: SeveralPeople,
  level: Level = "edit",
): Promise<{ adminPage: Page; memberId: string }> {
  const memberId = await shareShopWithMember(page, request, level);
  await openOnlineShop(page);
  return { adminPage: await openShopForAdmin(browser, server.origin), memberId };
}

/** Cleo's page with the shop open, as a guest who may comment. `prepare` has it before that. */
export async function openForGuest(
  { request, browser, server }: SeveralPeople,
  prepare: (guestPage: Page) => void = () => undefined,
): Promise<Page> {
  const guestPage = await openVisitorPage(browser, server.origin);
  await signUpInPage(guestPage, cleo);
  await makeGuest(request, guestPage, onlineShopId, "comment");
  prepare(guestPage);
  await openOnlineShop(guestPage);
  return guestPage;
}

export const peopleHere = (page: Page) => page.getByRole("group", { name: "People here" });
/** The initials of each avatar in the top bar, without the name that only a screen reader reads. */
export const avatars = (page: Page) => page.locator("[data-person-initials]");
export const avatarNamed = (page: Page, accessibleName: string) =>
  peopleHere(page).getByRole("button", { name: accessibleName, exact: true });
export const otherPointers = (page: Page) => page.locator("[data-other-pointer]");
export const outlineOf = (page: Page, objectId: string) =>
  page.locator(`[data-other-selection="${objectId}"]`);
export const namesAt = (page: Page, objectId: string) =>
  page.locator(`[data-other-selection-names="${objectId}"]`);

/** The lines of the others' cursors in the code editor, as far as it has drawn the text. */
export const codeCursors = (page: Page) => codeText(page).locator("[data-code-cursor]");
export const codeSelections = (page: Page) => codeText(page).locator("[data-code-selection]");
/** The line of the code with somebody's cursor in it. */
export const lineWithCursor = (page: Page) =>
  codeText(page)
    .locator(".cm-line")
    .filter({ has: page.locator("[data-code-cursor]") });

/** A message of a page's live connection, and when it passed, on this computer's clock. */
export type LiveFrame = { text: string; at: number; isSent: boolean };

/** Every message of the page's live connections from now on. Call it before the diagram is opened. */
export function recordLiveFrames(page: Page): LiveFrame[] {
  const frames: LiveFrame[] = [];
  page.on("websocket", (socket) => {
    const keep = (isSent: boolean) => (frame: { payload: string | Buffer }) => {
      frames.push({ text: String(frame.payload), at: Date.now(), isSent });
    };
    socket.on("framesent", keep(true));
    socket.on("framereceived", keep(false));
  });
  return frames;
}

export const isPresence = ({ text }: LiveFrame) => text.startsWith('{"type":"presence"');

/**
 * Selects a table and none of its columns. The whole shop is in view at 45%, where `clickHeader` is on
 * the last pixel of the header and may select the first column, whose row then has the outline.
 */
export const selectTable = (page: Page, tableId: string): Promise<void> =>
  header(page, tableId).click({ position: { x: 40, y: 2 } });

/** The corner of `users` in the shop, and its width, in diagram units. */
const usersTable = { x: 40, y: 70, width: 240 };

/** The page's zoom, measured on a table. */
export async function zoomOf(page: Page): Promise<number> {
  return (await boxOf(card(page, "users"))).width / usersTable.width;
}

/** Where a point of the diagram is on the page's screen. */
export async function screenPointOf(page: Page, point: { x: number; y: number }) {
  const box = await boxOf(card(page, "users"));
  const zoom = box.width / usersTable.width;
  return {
    x: box.x + (point.x - usersTable.x) * zoom,
    y: box.y + (point.y - usersTable.y) * zoom,
  };
}

/** Which point of the diagram the tip of the other person's pointer is at, to whole units. */
export async function placeOfPointer(page: Page): Promise<{ x: number; y: number }> {
  const [tip, users] = await Promise.all([
    boxOf(otherPointers(page).locator("svg")),
    boxOf(card(page, "users")),
  ]);
  const zoom = users.width / usersTable.width;
  return {
    x: Math.round((tip.x - users.x) / zoom + usersTable.x),
    y: Math.round((tip.y - users.y) / zoom + usersTable.y),
  };
}

/** Moves the page's mouse to a point of the diagram, in two steps so that it is a move. */
export async function pointAt(page: Page, point: { x: number; y: number }): Promise<void> {
  const { x, y } = await screenPointOf(page, point);
  await page.mouse.move(x - 4, y - 4);
  await page.mouse.move(x, y);
}
