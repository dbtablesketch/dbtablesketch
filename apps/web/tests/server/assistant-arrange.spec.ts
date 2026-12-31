// The card Arrange tables (AI-06.7), against the real binary and a provider inside the test: nothing moves
// before the click, only what the card lists moves, and one undo puts it back. Where the core puts tables
// is in `crates/dbtablesketch-core/tests/auto_layout_some_tables.rs`.
import type { Page } from "@playwright/test";

import { setUpThroughApi } from "./account-steps";
import {
  arrangeButton,
  arrangeCard,
  askAssistant,
  assistantTab,
  expectKeptChat,
  lastAnswer,
  openAgreedAssistant,
  openAssistantPreview,
  setAssistant,
  suggest,
  suggestLayout,
  suggestionReviewTitle,
  viewChanges,
} from "./assistant-steps";
import { card } from "../e2e/canvas-behavior-pages";
import { applyChanges, changeReview, expectReview } from "../e2e/change-review-pages";
import { onlineShopText, openOnlineShop, storedDocument } from "./diagram-steps";
import {
  startFakeAssistantProvider,
  type FakeAssistantProvider,
  type ModelTurn,
} from "./fake-assistant-provider";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

type ShopLayout = {
  tables: Record<string, { x: number; y: number; locked: boolean }>;
  groups: Record<string, unknown>;
  notes: Record<string, unknown>;
  relationships: Record<string, { bend?: unknown; route?: unknown }>;
};

let turns: ModelTurn[] = [];
let provider: FakeAssistantProvider;

test.beforeEach(async ({ page }) => {
  turns = [];
  provider = await startFakeAssistantProvider(
    "openai_compatible",
    () => turns.shift() ?? { text: "Nothing more." },
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
});
test.afterEach(() => provider.close());

/** The online shop with these tables locked, open with the assistant. */
async function openShop(page: Page, lockedTableIds: readonly string[] = []): Promise<void> {
  await setUpThroughApi(page.request);
  const shop = JSON.parse(onlineShopText) as { layout: ShopLayout };
  for (const id of lockedTableIds) {
    shop.layout.tables[id]!.locked = true;
  }
  const created = await page.request.post("/api/diagrams", { data: shop });
  expect(created.status()).toBe(201);
  await setAssistant(page.request, provider);
  await openOnlineShop(page);
  await openAgreedAssistant(page);
}

async function askToArrange(page: Page, turn: ModelTurn): Promise<void> {
  turns = [turn, { text: "These belong together." }];
  await askAssistant(page, "Organize the layout.");
  await expect(lastAnswer(page)).toContainText("These belong together.");
  await expect(arrangeCard(page)).toBeVisible();
}

const storedLayout = async (page: Page): Promise<ShopLayout> =>
  (await storedDocument(page)).document.layout as unknown as ShopLayout;

/** The tables that stand elsewhere than before. */
const movedTableIds = (before: ShopLayout, after: ShopLayout): string[] =>
  Object.keys(before.tables)
    .filter((id) => {
      const [from, to] = [before.tables[id]!, after.tables[id]!];
      return from.x !== to.x || from.y !== to.y;
    })
    .sort();

test("AI-06.7 the card moves only the tables and groups it lists, on a click and as one undo step", async ({
  page,
}) => {
  // One of the group's two tables is locked.
  await openShop(page, ["order_items"]);
  const before = await storedLayout(page);
  const { revision } = await storedDocument(page);
  await askToArrange(page, suggestLayout({ tables: ["coupons", "shipments"], groups: ["Sales"] }));
  await expect(arrangeCard(page).locator("[data-arrange-names] li")).toHaveText([
    "Group Sales",
    "coupons",
    "shipments",
  ]);
  expect((await storedDocument(page)).revision).toBe(revision);

  await arrangeButton(page).click();
  await expect(arrangeCard(page)).toContainText("The tables are arranged. Undo puts them back.");
  await expect.poll(async () => movedTableIds(before, await storedLayout(page))).not.toEqual([]);
  const after = await storedLayout(page);
  for (const id of movedTableIds(before, after)) {
    expect(["coupons", "orders", "shipments"]).toContain(id);
  }
  expect(after.notes).toEqual(before.notes);
  // The lines of what moved are automatic again, and all others are as they were.
  expect(after.relationships["shipments.order_id->orders.id"]?.route).toBeUndefined();
  expect(after.relationships["supplier_warehouses.supplier_id->suppliers.id"]).toEqual(
    before.relationships["supplier_warehouses.supplier_id->suppliers.id"],
  );

  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(() => storedLayout(page)).toEqual(before);
});

test("AI-06.7 for the whole diagram the card does what Reset all positions does", async ({
  page,
}) => {
  await openShop(page, ["users"]);
  const before = await storedLayout(page);
  await askToArrange(page, suggestLayout());
  await expect(arrangeCard(page)).toContainText("Every table moves to a tidy layout");
  await expect(arrangeCard(page).locator("[data-arrange-names]")).toHaveCount(0);
  await arrangeButton(page).click();
  await expect(arrangeCard(page)).toContainText("The tables are arranged.");
  await expect.poll(async () => movedTableIds(before, await storedLayout(page))).not.toEqual([]);
  const arranged = await storedLayout(page);
  expect(movedTableIds(before, arranged)).not.toContain("users");
  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(() => storedLayout(page)).toEqual(before);

  await page.getByRole("button", { name: "More canvas options" }).click();
  await page.getByRole("menuitem", { name: /^Reset all positions/ }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Reset all positions", exact: true })
    .click();
  await expect.poll(() => storedLayout(page)).toEqual(arranged);
});

test("AI-06.7 locked tables stay, and the card says that nothing was moved", async ({ page }) => {
  await openShop(page, ["coupons"]);
  const before = await storedDocument(page);
  await askToArrange(page, suggestLayout({ tables: ["coupons"] }));
  await arrangeButton(page).click();
  await expect(arrangeCard(page)).toContainText("Nothing was moved");
  expect(await storedDocument(page)).toEqual(before);
});

test("AI-06.7 the card is there after a reload, and a table that was deleted is not on it", async ({
  page,
}) => {
  await openShop(page);
  await askToArrange(page, suggestLayout({ tables: ["coupons", "payments"] }));
  await expectKeptChat(page, "These belong together.");
  await page.reload();
  await assistantTab(page).click();
  await expect(arrangeButton(page)).toBeEnabled();

  const names = page.locator("[data-arrange-names]");
  turns = [suggest([{ op: "table.delete", id: "coupons" }]), { text: "Without coupons." }];
  await askAssistant(page, "We have no coupons any more.");
  await viewChanges(page).click();
  await expectReview(page, suggestionReviewTitle);
  await applyChanges(page).click();
  await expect(changeReview(page)).toHaveCount(0);
  await expect(names).toHaveText(/^\s*payments\s*$/);
});

test("AI-06.7 the preview's card moves what it lists too, and one undo puts it back", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await openAssistantPreview(page, "assistant-arrange");
  // Only what is in view is drawn.
  await page.keyboard.press("Shift+1");
  await expect(card(page, "suppliers")).toBeVisible();
  // The preview's own canvas puts each card by its style.
  const placeOf = (tableId: string) =>
    card(page, tableId).evaluate((shown) => {
      const { left, top } = (shown as HTMLElement).style;
      return `${left} ${top}`;
    });
  const [orders, suppliers] = [await placeOf("orders"), await placeOf("suppliers")];
  const coupons = await placeOf("coupons");
  await arrangeButton(page).click();
  await expect(arrangeCard(page)).toContainText("The tables are arranged.");
  const placesNow = async () => [await placeOf("orders"), await placeOf("coupons")];
  await expect.poll(placesNow).not.toEqual([orders, coupons]);
  expect(await placeOf("suppliers")).toBe(suppliers);
  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(placesNow).toEqual([orders, coupons]);
});
