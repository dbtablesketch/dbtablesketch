// The names of tables in an answer locate them (AI-06.6), against the real binary and a provider inside
// the test.
import type { Operation } from "@dbtablesketch/core-protocol";
import type { Page } from "@playwright/test";

import { card, header } from "../e2e/canvas-behavior-pages";
import { applyChanges, changeReview, expectReview } from "../e2e/change-review-pages";
import {
  askAssistant,
  assistantButton,
  lastAnswer,
  openAgreedAssistant,
  setAssistant,
  suggest,
  suggestionReviewTitle,
  viewChanges,
} from "./assistant-steps";
import { openOnlineShop, storeOnlineShop } from "./diagram-steps";
import {
  startFakeAssistantProvider,
  type FakeAssistantProvider,
  type ModelTurn,
} from "./fake-assistant-provider";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

/** What the model does, a turn for each request; the test fills it before it asks. */
let turns: ModelTurn[] = [];
let provider: FakeAssistantProvider;

test.beforeEach(async ({ page }) => {
  turns = [];
  provider = await startFakeAssistantProvider(
    "openai_compatible",
    () => turns.shift() ?? { text: "Nothing more." },
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await storeOnlineShop(page);
  await setAssistant(page.request, provider);
  await openOnlineShop(page);
  await openAgreedAssistant(page);
});
test.afterEach(() => provider.close());

const selectedTable = (page: Page, tableId: string) =>
  page.locator(".svelte-flow__node.selected", { has: card(page, tableId) });
const plainCode = (page: Page, text: string) =>
  lastAnswer(page)
    .locator("code")
    .filter({ hasText: new RegExp(`^${text.replaceAll(".", "\\.")}$`) });

test("AI-06.6 a table's name in backticks locates the table, by pointer and by keyboard", async ({
  page,
}) => {
  turns = [{ text: "`orders` and **`coupons`** are tables, `wishlists` and `orders.id` are not." }];
  await askAssistant(page, "What is there?");
  await assistantButton(page, "orders").click();
  await expect(selectedTable(page, "orders")).toBeInViewport();
  await assistantButton(page, "coupons").focus();
  await page.keyboard.press("Enter");
  await expect(selectedTable(page, "coupons")).toBeInViewport();
  await expect(selectedTable(page, "orders")).toHaveCount(0);
  await expect(assistantButton(page, "coupons")).toBeFocused();
  for (const other of ["wishlists", "orders.id"]) {
    await expect(plainCode(page, other)).toHaveCount(1);
    await expect(assistantButton(page, other)).toHaveCount(0);
  }
});

test("AI-06.6 the name of a table that is deleted turns into text, and back when it is there again", async ({
  page,
}) => {
  turns = [{ text: "Nothing uses `coupons`." }];
  await askAssistant(page, "What can go?");
  await assistantButton(page, "coupons").click();
  await header(page, "coupons").click({ position: { x: 20, y: 6 } });
  await page.keyboard.press("Delete");
  await expect(card(page, "coupons")).toHaveCount(0);
  await expect(assistantButton(page, "coupons")).toHaveCount(0);
  await expect(plainCode(page, "coupons")).toHaveCount(1);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(assistantButton(page, "coupons")).toBeVisible();
  await expect(plainCode(page, "coupons")).toHaveCount(0);
});

test("AI-06.6 a name that two schemas have is a button only with its schema", async ({ page }) => {
  const addTable = (schemaName: string): Operation[] => [
    { op: "schema.add", schema: { id: `new_${schemaName}`, name: schemaName } },
    {
      op: "table.add",
      table: { id: `new_${schemaName}_logs`, name: "logs", schema_id: `new_${schemaName}` },
    },
  ];
  turns = [
    suggest([...addTable("auth"), ...addTable("audit")]),
    { text: "`logs` is there twice, as `auth.logs` and as `audit.logs`." },
  ];
  await askAssistant(page, "Add logs.");
  await viewChanges(page).click();
  await expectReview(page, suggestionReviewTitle);
  await applyChanges(page).click();
  await expect(changeReview(page)).toHaveCount(0);
  await expect(assistantButton(page, "auth.logs")).toBeVisible();
  await expect(assistantButton(page, "logs")).toHaveCount(0);
  await expect(plainCode(page, "logs")).toHaveCount(1);
  await assistantButton(page, "audit.logs").click();
  await expect(page.locator(".svelte-flow__node.selected")).toContainText("logs");
});

test("AI-06.6 a table in the reason of what was left out locates it too", async ({ page }) => {
  turns = [
    suggest([{ op: "column.update", id: "orders.status", set: { primary_key: true } }]),
    { text: "That does not work." },
  ];
  await askAssistant(page, "Give orders a second key.");
  const reasons = lastAnswer(page).locator("[data-left-out]");
  await expect(reasons).toContainText("Table orders already has a primary key");
  await reasons.getByRole("button", { name: "orders", exact: true }).press("Enter");
  await expect(selectedTable(page, "orders")).toBeInViewport();
});
