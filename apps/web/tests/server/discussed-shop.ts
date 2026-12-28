// The online shop as the tests of discussions about deleted and other objects need it (DS-05).
import type { Page } from "@playwright/test";

import { header } from "../e2e/canvas-behavior-pages";
import { onlineShopId, onlineShopText, openOnlineShop, storedDiagram } from "./diagram-steps";
import { expect } from "./server-fixture";

export const users = { kind: "table", id: "users" } as const;
export const orders = { kind: "table", id: "orders" } as const;
export const sales = { kind: "group", id: "sales" } as const;
export const reviewNote = { kind: "note", id: "note-review-key" } as const;

/** The shop with all of it in view. */
export async function openWholeShop(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openOnlineShop(page);
  await page.keyboard.press("Shift+1");
  await expect(header(page, "users")).toBeInViewport();
}

type ShopDocument = {
  schema: {
    tables: { group_id: string | null }[];
    groups: { id: string }[];
    notes: { id: string }[];
  };
  layout: { groups: Record<string, unknown>; notes: Record<string, unknown> };
};

/** The shop as a file without the group and the note. */
export function shopWithoutThem(): string {
  const shop = JSON.parse(onlineShopText) as ShopDocument;
  shop.schema.groups = shop.schema.groups.filter(({ id }) => id !== sales.id);
  shop.schema.notes = shop.schema.notes.filter(({ id }) => id !== reviewNote.id);
  for (const table of shop.schema.tables) {
    if (table.group_id === sales.id) {
      table.group_id = null;
    }
  }
  delete shop.layout.groups[sales.id];
  delete shop.layout.notes[reviewNote.id];
  return JSON.stringify(shop);
}

/** Saves the whole diagram through the API, as an import that replaces it does. */
export async function replaceShop(page: Page, text: string): Promise<void> {
  const { revision } = await storedDiagram(page);
  const stored = await page.request.put(`/api/diagrams/${onlineShopId}?base_revision=${revision}`, {
    data: text,
    headers: { "Content-Type": "application/json" },
  });
  expect(stored.status()).toBe(200);
}
