// What the assistant suggests, seen on the diagram before anything changes (AI-07.1 to AI-07.3, AI-03.3,
// AI-03.6), against the real binary and a provider inside the test. The page is a member of the shop's
// team with edit; `request` is the admin, who changes the diagram meanwhile.
import type { Operation } from "@dbtablesketch/core-protocol";
import type { Page } from "@playwright/test";

import { card, clickHeader } from "../e2e/canvas-behavior-pages";
import {
  applyChanges,
  changeReview,
  closeReview,
  expectReview,
  handOverChanges,
  reviewedTable,
  reviewNotice,
  reviewRefusal,
  reviewRow,
} from "../e2e/change-review-pages";
import { grantLevel, shareShopWithMember } from "./access-steps";
import {
  askAssistant,
  assistantButton,
  assistantField,
  lastAnswer,
  openAgreedAssistant,
  setAssistant,
} from "./assistant-steps";
import { openOnlineShop, storedDiagram, storedDocument } from "./diagram-steps";
import {
  startFakeAssistantProvider,
  type FakeAssistantProvider,
  type ModelTurn,
} from "./fake-assistant-provider";
import { openShopForAdmin } from "./live-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const reviewTitle = "Changes the assistant suggests";
const suggest = (ops: unknown[]): ModelTurn => ({
  tool: "suggest_changes",
  arguments: { version: 1, ops },
});

/** Adds a table, renames a column of users and deletes the coupons. */
const wishlistOperations: Operation[] = [
  {
    op: "table.add",
    table: {
      id: "new_wishlists",
      name: "wishlists",
      columns: [
        {
          id: "new_wishlists_id",
          name: "id",
          type: { name: "uuid", params: [], array_dims: 0 },
          primary_key: true,
        },
      ],
    },
  },
  { op: "column.update", id: "users.email", set: { name: "email_address" } },
  { op: "table.delete", id: "coupons" },
];

/** What the model does, a turn for each request; the test fills it before it asks. */
let turns: ModelTurn[] = [];
let provider: FakeAssistantProvider;
let memberId = "";

test.beforeEach(async ({ page, request }) => {
  turns = [];
  provider = await startFakeAssistantProvider(
    "openai_compatible",
    () => turns.shift() ?? { text: "Nothing more." },
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  memberId = await shareShopWithMember(page, request, "edit");
  await setAssistant(request, provider);
  await openOnlineShop(page);
  await openAgreedAssistant(page);
});
test.afterEach(() => provider.close());

const suggestionCounts = (page: Page) => lastAnswer(page).locator("[data-suggestion-counts]");
const viewChanges = (page: Page) =>
  lastAnswer(page).getByRole("button", { name: "View changes", exact: true });

const selectedTable = (page: Page, tableId: string) =>
  page.locator(".svelte-flow__node.selected", { has: card(page, tableId) });

/** Asks, and waits for the suggestion of the answer. */
async function askForWishlists(page: Page): Promise<void> {
  // The words are wrong, so whoever counted by them would be found out.
  turns = [suggest(wishlistOperations), { text: "I added 12 tables and removed nothing." }];
  await askAssistant(page, "People ask for wishlists.");
  await expect(viewChanges(page)).toBeVisible();
}

async function storedTableNames(page: Page): Promise<string[]> {
  return (await storedDocument(page)).document.schema.tables.map(({ name }) => name);
}

test("AI-07.1 the line has the core's counts, whatever the assistant's words say", async ({
  page,
}) => {
  await askForWishlists(page);
  await expect(lastAnswer(page)).toContainText("I added 12 tables");
  await expect(suggestionCounts(page)).toHaveText(
    /^1 table added, 1 column changed, 1 table removed/,
  );
});

test("AI-07.2 View changes shows them on the diagram, and Close leaves everything as it was", async ({
  page,
}) => {
  await clickHeader(page, "orders");
  await expect(selectedTable(page, "orders")).toHaveCount(1);
  const savedState = await page.getByTestId("saved-state").textContent();
  await askForWishlists(page);
  await expect(page.getByRole("button", { name: "Apply", exact: true })).toHaveCount(0);

  await viewChanges(page).click();
  await expectReview(page, reviewTitle);
  await expect(reviewRow(page, "email renamed to email_address")).toBeVisible();
  await expect(reviewedTable(page, "coupons")).toHaveAttribute("data-change", "removed");
  await closeReview(page).click();
  await expect(changeReview(page)).toHaveCount(0);

  await expect(viewChanges(page)).toBeFocused();
  await expect(card(page, "coupons")).toHaveCount(1);
  await expect(selectedTable(page, "orders")).toHaveCount(1);
  await expect(
    page.getByRole("toolbar", { name: "Canvas controls" }).getByRole("button", { name: "Undo" }),
  ).toBeDisabled();
  expect(await page.getByTestId("saved-state").textContent()).toBe(savedState);
  expect((await storedDiagram(page)).revision).toBe(1);
});

test("AI-07.2 no key applies or opens anything while the focus is in the field", async ({
  page,
}) => {
  await askForWishlists(page);
  await assistantField(page).focus();
  for (const key of ["Enter", "ControlOrMeta+Enter", "Alt+Enter", "Escape"]) {
    await page.keyboard.press(key);
    await expect(changeReview(page)).toHaveCount(0);
  }
  await expect(viewChanges(page)).toBeVisible();
  expect(await storedTableNames(page)).toContain("coupons");
  expect((await storedDiagram(page)).revision).toBe(1);
});

test("AI-07.3 it follows the other person's changes, and Apply does what is listed now", async ({
  page,
  browser,
  server,
}) => {
  const adminPage = await openShopForAdmin(browser, server.origin);
  await askForWishlists(page);
  await viewChanges(page).click();
  await expectReview(page, reviewTitle);

  // Elsewhere: nothing is in the way.
  await clickHeader(adminPage, "categories");
  await adminPage.keyboard.press("Delete");
  await expect(reviewedTable(page, "categories")).toHaveCount(0);
  await expect(reviewNotice(page)).toHaveText("");
  await expect(applyChanges(page)).toBeEnabled();

  // In what is listed.
  await handOverChanges(adminPage, {
    title: "Theirs",
    operations: [{ op: "column.update", id: "users.email", set: { name: "mail" } }],
    undoLabel: "Theirs",
  });
  await expectReview(adminPage, "Theirs");
  await applyChanges(adminPage).click();
  await expect(reviewNotice(page)).toHaveText(/^The diagram has changed\./);
  await expect(reviewRow(page, "mail renamed to email_address")).toBeVisible();
  expect(await storedTableNames(page)).toContain("coupons");

  await applyChanges(page).click();
  await expect(changeReview(page)).toHaveCount(0);
  await expect(lastAnswer(page)).toContainText("Applied:");
  await expect.poll(() => storedTableNames(page)).toContain("wishlists");
  const tableNames = await storedTableNames(page);
  expect(tableNames).not.toContain("coupons");
  expect(tableNames).not.toContain("categories");
  await adminPage.context().close();
});

test("AI-07.3 what does not fit any more opens with the reason in names and without Apply, until it fits", async ({
  page,
  browser,
  server,
}) => {
  const adminPage = await openShopForAdmin(browser, server.origin);
  await askForWishlists(page);
  await clickHeader(adminPage, "users");
  await adminPage.keyboard.press("Delete");
  await expect(card(page, "users")).toHaveCount(0);

  await viewChanges(page).click();
  await expect(changeReview(page).getByRole("alert")).toContainText(
    /Change 2 cannot be made: .*users\.email/,
  );
  await expect(applyChanges(page)).toBeDisabled();
  await adminPage.keyboard.press("ControlOrMeta+z");
  await expectReview(page, reviewTitle);
  await expect(reviewRefusal(page)).toHaveCount(0);
  await expect(applyChanges(page)).toBeEnabled();
  await adminPage.context().close();
});

test("AI-07.3 a level that ends closes the review, and nothing is applied", async ({
  page,
  request,
}) => {
  await askForWishlists(page);
  await viewChanges(page).click();
  await expectReview(page, reviewTitle);
  await grantLevel(request, memberId, "view");
  await expect(changeReview(page)).toHaveCount(0);
  expect(await storedTableNames(page)).toContain("coupons");
});

test("AI-03.3 the parts that fit are offered beside the reason for the others, and with none there is no View changes", async ({
  page,
}) => {
  const refused = suggest([{ op: "table.delete", id: "no_such_table" }]);
  // It goes back to the model three times.
  const refusedParts = [refused, refused, refused, refused];
  turns = [suggest(wishlistOperations), ...refusedParts, { text: "Done." }];
  await askAssistant(page, "People ask for wishlists.");
  const leftOut = lastAnswer(page).locator("[data-left-out]");
  await expect(leftOut).toContainText(
    "Part of this answer did not fit your diagram and was left out.",
  );
  await expect(leftOut).toContainText("no_such_table");
  await expect(suggestionCounts(page)).toHaveText(/^1 table added/);
  await expect(viewChanges(page)).toBeVisible();

  turns = [...refusedParts, { text: "I could not do it." }];
  await askAssistant(page, "Remove a table.");
  await expect(lastAnswer(page)).toContainText("I could not do it.");
  await expect(leftOut).toBeVisible();
  await expect(viewChanges(page)).toHaveCount(0);
});

test("AI-03.6 an answer in words with SQL changes nothing and has no View changes", async ({
  page,
}) => {
  turns = [{ text: "Run this:\n\n```sql\nDROP TABLE coupons;\n```" }];
  await askAssistant(page, "How do I remove the coupons?");
  await expect(lastAnswer(page)).toContainText("DROP TABLE coupons;");
  await expect(assistantButton(page, "Send")).toBeVisible();
  await expect(viewChanges(page)).toHaveCount(0);
  await expect(card(page, "coupons")).toHaveCount(1);
  expect((await storedDiagram(page)).revision).toBe(1);
});
