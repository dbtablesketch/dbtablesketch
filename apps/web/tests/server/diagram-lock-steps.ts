// Shared steps of the tests of a locked diagram that several people have open (DM-12), against the real
// binary: Ada, the admin, and Bea, a member in the test's own page, both with the online shop open.
import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { uncoverLowerRightTables } from "../e2e/canvas-behavior-pages";
import { lockMark } from "../e2e/diagram-lock-pages";
import { shareShopWithMember, type Level } from "./access-steps";
import { onlineShopId, openOnlineShop, storedDocument } from "./diagram-steps";
import {
  followLiveConnection,
  openFollowedShopForAdmin,
  type FollowedConnection,
} from "./live-steps";
import { expect } from "./server-fixture";

export type Person = { page: Page; connection: FollowedConnection };
type People = { page: Page; request: APIRequestContext; browser: Browser; origin: string };

/** Both live, Bea with this level. */
export async function openForAdaAndBea(
  { page, request, browser, origin }: People,
  level: Level = "edit",
): Promise<{ ada: Person; bea: Person }> {
  await shareShopWithMember(page, request, level);
  const connection = await followLiveConnection(page);
  await openOnlineShop(page);
  const ada = await openFollowedShopForAdmin(browser, origin);
  await uncoverLowerRightTables(page);
  await uncoverLowerRightTables(ada.page);
  await expect.poll(() => connection.hasJoined()).toBe(true);
  await expect.poll(() => ada.connection.hasJoined()).toBe(true);
  return { ada, bea: { page, connection } };
}

/** The list of what the server did not take (RT-04.5). */
export const refusedList = (page: Page) =>
  page.getByRole("dialog", { name: "Some of your changes met somebody else's" });

/** A message that is not in a list or a dialog. */
export const toastWith = (page: Page, text: string) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });

export async function expectLocked(page: Page, isLocked: boolean): Promise<void> {
  await expect(lockMark(page)).toHaveCount(isLocked ? 1 : 0);
}

type LockedDocument = { settings: { locked: boolean } };

/** Whether the server has the diagram locked. */
export async function isStoredLocked(page: Page, diagramId = onlineShopId): Promise<boolean> {
  const { document } = await storedDocument(page, diagramId);
  return (document as unknown as LockedDocument).settings.locked;
}

/** Locks or unlocks a diagram through the API, as an editor without a live connection does. */
export async function setLockThroughApi(
  request: APIRequestContext,
  isLocked: boolean,
  diagramId = onlineShopId,
): Promise<void> {
  const address = `/api/diagrams/${diagramId}`;
  const read = await request.get(address);
  expect(read.status()).toBe(200);
  const { revision, document } = (await read.json()) as {
    revision: number;
    document: LockedDocument;
  };
  const saved = await request.put(`${address}?base_revision=${revision}`, {
    data: { ...document, settings: { ...document.settings, locked: isLocked } },
  });
  expect(saved.status()).toBe(200);
}
