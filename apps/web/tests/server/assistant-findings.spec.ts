// The findings of a review (AI-04.2, AI-04.3, AI-04.6): cards in the chat and badges on the canvas, in the
// design preview and in the editor against the real binary and a provider inside the test.
import type { Page } from "@playwright/test";

import { card, header } from "../e2e/canvas-behavior-pages";
import { downloadBytes, openExportWithFormat } from "../e2e/export-images-pages";
import { setUpThroughApi } from "./account-steps";
import {
  askAssistant,
  assistantButton,
  assistantPanel,
  assistantTab,
  expectKeptChat,
  findingBadge,
  findingCard,
  findingTitle,
  lastAnswer,
  openAgreedAssistant,
  openAssistantPreview,
  reportFindings,
  setAssistant,
} from "./assistant-steps";
import { openOnlineShop, storedDocument, storeOnlineShop } from "./diagram-steps";
import { badgeOf } from "./discussion-badge-steps";
import {
  discussionsTab,
  expectNoAxeViolationsInPanel,
  startDiscussionThroughApi,
} from "./discussion-steps";
import {
  startFakeAssistantProvider,
  type FakeAssistantProvider,
  type ModelTurn,
} from "./fake-assistant-provider";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const renameTitle = "The name says too little";
const typeTitle = "Prices can become too large";
const brokenTitle = "Coupons are never used";
const unknownTitle = "Invoices are missing";
const wordsTitle = "Nobody knows who changed a price";

const findings = [
  {
    title: renameTitle,
    reason: "It is read as a name.",
    tables: ["users"],
    change: {
      version: 1,
      ops: [{ op: "column.update", id: "users.email", set: { name: "email_address" } }],
    },
  },
  {
    title: typeTitle,
    reason: "An integer ends at 21 million.",
    tables: ["products", "users"],
    change: {
      version: 1,
      ops: [
        {
          op: "column.update",
          id: "products.price_cents",
          set: { type: { name: "bigint", params: [], array_dims: 0 } },
        },
      ],
    },
  },
  {
    title: brokenTitle,
    reason: "No order has one.",
    tables: ["coupons"],
    change: { version: 1, ops: [{ op: "table.delete", id: "no-such-table" }] },
  },
  { title: unknownTitle, reason: "Nothing says what was paid.", tables: ["invoices"] },
  { title: wordsTitle, reason: "Somebody has to <b>decide</b>.", tables: ["products"] },
];

let turns: ModelTurn[] = [];
let provider: FakeAssistantProvider;

test.beforeEach(async ({ page }) => {
  turns = [reportFindings(findings), { text: "I found five things." }];
  provider = await startFakeAssistantProvider(
    "openai_compatible",
    () => turns.shift() ?? { text: "Nothing more." },
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
});
test.afterEach(() => provider.close());

async function openReviewedShop(page: Page): Promise<void> {
  await storeOnlineShop(page);
  await setAssistant(page.request, provider);
  await openWholeShop(page);
  await openAgreedAssistant(page);
  await askAssistant(page, "Review this schema.");
  await expect(lastAnswer(page)).toContainText("I found five things.");
}

async function openWholeShop(page: Page): Promise<void> {
  await openOnlineShop(page);
  await page.keyboard.press("Shift+1");
  await expect(header(page, "users")).toBeInViewport();
}

test("AI-04.2 a card has its reason, its tables and its change with the old and the new value", async ({
  page,
}) => {
  await openReviewedShop(page);
  const before = await storedDocument(page);
  await expect(assistantPanel(page).locator("[data-finding]")).toHaveCount(5);
  // Folded until somebody looks.
  await expect(assistantPanel(page)).not.toContainText("It is read as a name.");
  await expect(findingTitle(page, typeTitle)).toHaveAttribute("aria-expanded", "false");
  await findingTitle(page, typeTitle).click();
  await expect(findingTitle(page, typeTitle)).toHaveAttribute("aria-expanded", "true");
  const typeCard = findingCard(page, typeTitle);
  await expect(typeCard).toContainText("An integer ends at 21 million.");
  await expect(typeCard.locator("[data-change-line]")).toContainText(/integer.*bigint/);

  await typeCard.locator("[data-finding-tables]").getByRole("button", { name: "products" }).click();
  await expect(
    page.locator(".svelte-flow__node.selected", { has: card(page, "products") }),
  ).toBeVisible();
  // Looking changes nothing.
  expect(await storedDocument(page)).toEqual(before);
});

test("AI-04.3 a finding that cannot be applied says why, and offers nothing to apply", async ({
  page,
}) => {
  await openReviewedShop(page);
  const reasons: [title: string, reason: string][] = [
    [brokenTitle, "The change for this does not fit your diagram:"],
    [unknownTitle, "the diagram has no table invoices."],
    [wordsTitle, "There is no change to apply for this one."],
  ];
  for (const [title, reason] of reasons) {
    await findingTitle(page, title).click();
    const shownCard = findingCard(page, title);
    await expect(shownCard.locator("[data-finding-problem]")).toContainText(reason);
    await expect(shownCard.getByRole("button", { name: /^Apply/ })).toHaveCount(0);
    await expect(shownCard.locator("[data-finding-changes]")).toHaveCount(0);
  }
  // What the model wrote is text.
  await expect(findingCard(page, wordsTitle)).toContainText("Somebody has to <b>decide</b>.");
});

test("AI-04.2 the badge of a table opens its first card, by a click and with the keyboard", async ({
  page,
}) => {
  await openReviewedShop(page);
  await expect(findingBadge(page, "users")).toHaveText("2");
  await expect(findingBadge(page, "users")).toHaveAccessibleName(
    "users, 2 findings of the assistant",
  );
  await expect(page.locator("[data-finding-badge]")).toHaveCount(3);
  await page.getByRole("button", { name: "Close the right panel" }).click();
  await expect(assistantPanel(page)).toHaveCount(0);

  await findingBadge(page, "products").click();
  await expect(findingTitle(page, typeTitle)).toBeFocused();
  await expect(findingTitle(page, typeTitle)).toBeInViewport();
  await expect(findingCard(page, typeTitle)).toHaveAttribute("data-finding-open", "true");
  await expect(findingCard(page, renameTitle)).toHaveAttribute("data-finding-open", "false");

  await findingBadge(page, "users").focus();
  await page.keyboard.press("Enter");
  await expect(findingTitle(page, renameTitle)).toBeFocused();
  await expect(findingCard(page, renameTitle)).toHaveAttribute("data-finding-open", "true");
});

test("AI-04.2 with a discussion a table has two badges, and Tab reaches both after the table", async ({
  page,
}) => {
  await openReviewedShop(page);
  await startDiscussionThroughApi(page.request, "Why no phone?", { kind: "table", id: "users" });
  await expect(badgeOf(page, "users")).toHaveText("1");
  await expect(findingBadge(page, "users")).toHaveText("2");

  await badgeOf(page, "users").focus();
  await page.keyboard.press("Tab");
  await expect(findingBadge(page, "users")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(badgeOf(page, "users")).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(findingBadge(page, "users")).not.toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(findingBadge(page, "users")).toBeFocused();

  await badgeOf(page, "users").click();
  await expect(discussionsTab(page)).toHaveAttribute("aria-selected", "true");
  await findingBadge(page, "users").click();
  await expect(assistantTab(page)).toHaveAttribute("aria-selected", "true");
  await expect(findingTitle(page, renameTitle)).toBeFocused();
});

test("AI-04.2 the exported image and presentation mode have no badge of a finding", async ({
  page,
}) => {
  await openReviewedShop(page);
  await expect(findingBadge(page, "users")).toBeVisible();
  const exportPng = async () => {
    const bytes = await downloadBytes(page, await openExportWithFormat(page, "PNG"));
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    return bytes;
  };
  const withBadges = await exportPng();

  await page.getByRole("button", { name: "Present", exact: true }).click();
  await expect(card(page, "users")).toBeVisible();
  await expect(page.locator("[data-finding-badge]")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(findingBadge(page, "users")).toBeVisible();

  await assistantButton(page, "New chat").click();
  await expect(page.locator("[data-finding-badge]")).toHaveCount(0);
  const without = await exportPng();
  expect(withBadges.length).toBeGreaterThan(1000);
  expect(withBadges.equals(without)).toBe(true);
});

test("AI-04.6 Dismiss takes the card and its badge away, also after a reload, until Show dismissed", async ({
  page,
}) => {
  await openReviewedShop(page);
  const dismiss = async (title: string) => {
    await findingTitle(page, title).click();
    await assistantButton(page, `Dismiss: ${title}`).click();
    await expect(findingCard(page, title)).toHaveCount(0);
  };
  await dismiss(brokenTitle);
  await expect(findingBadge(page, "coupons")).toHaveCount(0);
  await expect(findingTitle(page, unknownTitle)).toBeFocused();
  await dismiss(renameTitle);
  await expect(findingBadge(page, "users")).toHaveText("1");
  // The second one, of the only finding that has just this table.
  await expectKeptChat(
    page,
    '"tableIds":["users"],"unknownTables":[],"hasChange":true,"changeProblem":null,"isDismissed":true',
  );

  await page.reload();
  await expect(header(page, "users")).toBeVisible();
  await assistantTab(page).click();
  await expect(assistantPanel(page).locator("[data-finding]")).toHaveCount(3);
  await expect(findingBadge(page, "users")).toHaveText("1");
  await expect(findingBadge(page, "coupons")).toHaveCount(0);

  await assistantButton(page, "Show 2 dismissed").click();
  await expect(assistantPanel(page).locator("[data-finding]")).toHaveCount(5);
  await expect(findingBadge(page, "users")).toHaveText("2");
  await expect(findingBadge(page, "coupons")).toBeVisible();
});

test("AI-04.6 no finding is sent to the server or stored there", async ({ page }) => {
  const sentTexts: string[] = [];
  page.on("request", (request) => sentTexts.push(`${request.url()} ${request.postData() ?? ""}`));
  await openReviewedShop(page);
  await findingTitle(page, renameTitle).click();
  await expect(findingCard(page, renameTitle).locator("[data-change-line]")).toBeVisible();
  await assistantButton(page, `Dismiss: ${renameTitle}`).click();
  await expectKeptChat(page, '"isDismissed":true');
  for (const { title, reason } of findings) {
    expect(sentTexts.filter((text) => text.includes(title) || text.includes(reason))).toEqual([]);
  }
  const stored = JSON.stringify(await storedDocument(page));
  expect(stored).not.toContain(renameTitle);
});

test("AI-04.2 the preview has the same cards and badges, and axe finds nothing in an open card", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  await openAssistantPreview(page, "assistant-findings");
  await page.keyboard.press("Shift+1");
  await expect(findingBadge(page, "products")).toHaveText("2");
  await findingBadge(page, "orders").click();
  const indexCard = assistantPanel(page).locator('[data-finding-open="true"]');
  await expect(indexCard).toHaveCount(1);
  await expect(indexCard.locator("[data-finding-changes]")).toContainText("orders_placed_at");
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await expectNoAxeViolationsInPanel(page, `an open card, ${colorScheme}`);
  }
});

test("AI-04.2 thirty findings are a list to look through, whose cards open one by one", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  await openAssistantPreview(page, "assistant-many-findings");
  const titles = assistantPanel(page).locator("[data-finding] h2 button");
  await expect(titles).toHaveCount(30);
  await expect(assistantPanel(page).locator("[data-finding-reason]")).toHaveCount(0);
  await titles.nth(20).click();
  await expect(assistantPanel(page).locator("[data-finding-reason]")).toHaveCount(1);
  // The panel does not run to its end while the card grows.
  await expect(assistantPanel(page).locator("[data-finding-changes]")).toBeVisible();
  await expect(titles.nth(20)).toBeInViewport();
});
