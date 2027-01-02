// Applying what a review found (AI-04.4) and cards that follow the diagram (AI-04.5), against the real
// binary and a provider inside the test. The page is a member of the shop's team with edit; `request` is
// the admin, who has the diagram open too where a test is about two people.
import type { Operation } from "@dbtablesketch/core-protocol";
import type { Browser, Locator, Page } from "@playwright/test";

import { card, header } from "../e2e/canvas-behavior-pages";
import {
  applyChanges,
  browserThatHandsOver,
  changeReview,
  closeReview,
  expectReview,
  handOverChanges,
  reviewCounts,
} from "../e2e/change-review-pages";
import { shareShopWithMember } from "./access-steps";
import { setUpThroughApi } from "./account-steps";
import {
  askAssistant,
  assistantButton,
  assistantPanel,
  assistantTab,
  findingBadge,
  findingCard,
  findingTitle,
  lastAnswer,
  openAgreedAssistant,
  openAssistantPreview,
  reportFindings,
  setAssistant,
  suggestionReviewTitle,
} from "./assistant-steps";
import { openOnlineShop, storedDocument } from "./diagram-steps";
import { expectNoAxeViolationsInPanel } from "./discussion-steps";
import {
  startFakeAssistantProvider,
  type FakeAssistantProvider,
  type ModelTurn,
} from "./fake-assistant-provider";
import { openShopForAdmin } from "./live-steps";
import { expect, test } from "./server-fixture";

test.use({ ...browserThatHandsOver, viewport: { width: 1600, height: 1000 } });

const stepName = "Apply the assistant's changes";

const typeOf = (name: string) => ({ name, params: [], array_dims: 0 });
const found = (title: string, tables: string[], ...ops: Operation[]) => ({
  title,
  reason: `Why: ${title}`,
  tables,
  change: { version: 1, ops },
});
const renameEmail = found("The name says too little", ["users"], {
  op: "column.update",
  id: "users.email",
  set: { name: "email_address" },
});
const largerPrice = found("Prices can become too large", ["products"], {
  op: "column.update",
  id: "products.price_cents",
  set: { type: typeOf("bigint") },
});
const addIndex = found("Orders are searched without an index", ["orders"], {
  op: "index.add",
  table_id: "orders",
  index: {
    id: "new_orders_placed_at",
    name: "orders_placed_at",
    kind: "index",
    method: null,
    comment: "",
    parts: [{ column_id: "orders.placed_at", order: "asc" }],
  },
});
const deleteUsers = found("Users are kept elsewhere", ["users"], {
  op: "table.delete",
  id: "users",
});
const decimalPrice = found("Prices need parts of a cent", ["products"], {
  op: "column.update",
  id: "products.price_cents",
  set: { type: typeOf("double precision") },
});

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

type Finding = ReturnType<typeof found>;

async function openReview(
  page: Page,
  request: Parameters<typeof shareShopWithMember>[1],
  ...findings: Finding[]
): Promise<void> {
  await shareShopWithMember(page, request, "edit");
  await setAssistant(request, provider);
  await openOnlineShop(page);
  await openAgreedAssistant(page);
  turns = [reportFindings(findings), { text: "That is all." }];
  await askAssistant(page, "Review this schema.");
  await expect(lastAnswer(page)).toContainText("That is all.");
  await showWholeDiagram(page);
}

/** What was applied is shown in the middle, and only tables near the view are drawn. */
const showWholeDiagram = async (page: Page): Promise<void> => {
  await page.getByRole("button", { name: "Fit to view" }).click();
  await expect(header(page, "users")).toBeInViewport();
};

const applyButton = (page: Page, { title }: Finding): Locator =>
  assistantButton(page, `Apply: ${title}`);
const selectBox = (page: Page, { title }: Finding): Locator =>
  assistantPanel(page).getByRole("checkbox", { name: `Select: ${title}`, exact: true });
const reviewSelected = (page: Page): Locator => assistantButton(page, "Review selected");
const reviewNotice = (page: Page): Locator =>
  assistantPanel(page).locator("[data-findings-notice]");

/** It says why nothing opens, so it is only marked as disabled. Playwright clicks no such button by itself. */
const clickReviewWithNothingSelected = async (page: Page): Promise<void> => {
  await expect(reviewSelected(page)).toHaveAttribute("aria-disabled", "true");
  await reviewSelected(page).click({ force: true });
};

const expectState = (page: Page, { title }: Finding, state: "open" | "done" | "unfit") =>
  expect(findingCard(page, title)).toHaveAttribute("data-finding-state", state);

/** Two clicks with nothing between them, as from a quick hand. */
const clickTwice = (button: Locator): Promise<void> =>
  button.evaluate((element) => {
    (element as HTMLElement).click();
    (element as HTMLElement).click();
  });

/** Changes the diagram as somebody who has it open does. */
async function changeDiagram(page: Page, ...operations: Operation[]): Promise<void> {
  await handOverChanges(page, { title: "Theirs", operations, undoLabel: "Theirs" });
  await expectReview(page, "Theirs");
  await applyChanges(page).click();
  await expect(changeReview(page)).toHaveCount(0);
}

const openForAdmin = (browser: Browser, server: { origin: string }) =>
  openShopForAdmin(browser, server.origin);

test("AI-04.4 Apply on a card applies what it lists once, as one undo step, and Undo opens it again", async ({
  page,
  request,
}) => {
  await openReview(page, request, renameEmail, addIndex);
  const before = (await storedDocument(page)).document.schema;
  await findingTitle(page, addIndex.title).click();
  const shownCard = findingCard(page, addIndex.title);
  await expect(shownCard.locator("[data-finding-changes]")).toContainText("orders_placed_at");
  // A click by a script does not move the focus, as one of a person does.
  await applyButton(page, addIndex).focus();
  await clickTwice(applyButton(page, addIndex));
  await expectState(page, addIndex, "done");
  await expect(shownCard).toContainText("Your diagram has this change already.");
  await expect(shownCard).toBeFocused();
  await expect(applyButton(page, addIndex)).toHaveCount(0);
  await expect(selectBox(page, addIndex)).toHaveCount(0);
  await expect(findingBadge(page, "orders")).toHaveCount(0);
  await expectState(page, renameEmail, "open");
  const orderIndexes = async () => {
    const { tables } = (await storedDocument(page)).document.schema;
    const orders = tables.find(({ id }) => id === "orders") as unknown as {
      indexes: { name: string | null }[];
    };
    return orders.indexes.filter(({ name }) => name === "orders_placed_at").length;
  };
  await expect.poll(orderIndexes).toBe(1);

  // One step for all of it, and nothing before it.
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.getByText(`Undone: ${stepName}`).first()).toBeAttached();
  await expectState(page, addIndex, "open");
  await expect.poll(async () => (await storedDocument(page)).document.schema).toEqual(before);
  // What it adds has the same id each time, and is applied again all the same.
  await applyButton(page, addIndex).click();
  await expectState(page, addIndex, "done");
  await expect.poll(orderIndexes).toBe(1);
});

test("AI-04.4 Review selected opens one review of all selected cards, applied together as one step", async ({
  page,
  request,
}) => {
  await openReview(page, request, renameEmail, largerPrice, addIndex);
  await clickReviewWithNothingSelected(page);
  await expect(reviewNotice(page)).toHaveText("Select the findings to review together first.");
  await expect(changeReview(page)).toHaveCount(0);
  for (const finding of [addIndex, renameEmail, largerPrice]) {
    await selectBox(page, finding).check();
  }
  await selectBox(page, largerPrice).uncheck();
  await clickTwice(reviewSelected(page));
  await expectReview(page, suggestionReviewTitle);
  await expect(reviewCounts(page)).toContainText("1 added");
  await expect(reviewCounts(page)).toContainText("1 changed");
  // Closing applies nothing.
  await closeReview(page).click();
  await expect(changeReview(page)).toHaveCount(0);
  await expectState(page, renameEmail, "open");

  await selectBox(page, largerPrice).check();
  await reviewSelected(page).click();
  await expectReview(page, suggestionReviewTitle);
  await expect(reviewCounts(page)).toContainText("2 changed");
  await applyChanges(page).click();
  await expect(changeReview(page)).toHaveCount(0);
  for (const finding of [addIndex, renameEmail, largerPrice]) {
    await expectState(page, finding, "done");
  }
  await expect(page.locator("[data-finding-badge]")).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+z");
  for (const finding of [addIndex, renameEmail, largerPrice]) {
    await expectState(page, finding, "open");
  }
});

test("AI-04.4 two cards that do not go together are both named, and nothing is applied", async ({
  page,
  request,
}) => {
  await openReview(page, request, renameEmail, largerPrice, addIndex, deleteUsers, decimalPrice);
  const before = await storedDocument(page);
  const clashes: [Finding, Finding][] = [
    // Whichever comes first, the other one would be lost.
    [renameEmail, deleteUsers],
    [largerPrice, decimalPrice],
  ];
  for (const clashing of clashes) {
    for (const finding of [addIndex, ...clashing]) {
      await selectBox(page, finding).check();
    }
    await reviewSelected(page).click();
    await expect(reviewNotice(page)).toHaveText(
      `"${clashing[0].title}" and "${clashing[1].title}" do not go together. Nothing was applied. Select only one of them.`,
    );
    await expect(changeReview(page)).toHaveCount(0);
    for (const finding of [addIndex, ...clashing]) {
      await selectBox(page, finding).uncheck();
    }
  }
  await expect(reviewNotice(page)).toHaveText("");
  expect(await storedDocument(page)).toEqual(before);
});

test("AI-04.5 after somebody else's change a card is done or says why it does not fit, and is open again after their undo", async ({
  page,
  request,
  browser,
  server,
}) => {
  await openReview(page, request, renameEmail, largerPrice, addIndex);
  const adminPage = await openForAdmin(browser, server);
  await selectBox(page, renameEmail).check();
  await findingTitle(page, renameEmail.title).click();
  await findingTitle(page, largerPrice.title).click();
  await expect(applyButton(page, renameEmail)).toBeVisible();
  await expect(applyButton(page, largerPrice)).toBeVisible();

  await changeDiagram(
    adminPage,
    { op: "column.update", id: "users.email", set: { name: "email_address" } },
    { op: "table.delete", id: "products" },
  );
  await expectState(page, renameEmail, "done");
  await expectState(page, largerPrice, "unfit");
  await expectState(page, addIndex, "open");
  await expect(findingCard(page, renameEmail.title)).toContainText("Done");
  await expect(
    findingCard(page, largerPrice.title).locator("[data-finding-problem]"),
  ).toContainText("products.price_cents does not exist");
  for (const finding of [renameEmail, largerPrice]) {
    await expect(applyButton(page, finding)).toHaveCount(0);
    await expect(selectBox(page, finding)).toHaveCount(0);
  }
  // It was selected before, and is no part of a review now.
  await clickReviewWithNothingSelected(page);
  await expect(reviewNotice(page)).toHaveText("Select the findings to review together first.");
  await expectNoAxeViolationsInPanel(page, "a card that is done and one that does not fit");

  // While the panel is away nothing is checked, and at once when it is back.
  await page.getByRole("button", { name: "Close the right panel" }).click();
  await adminPage.keyboard.press("ControlOrMeta+z");
  await expect(card(page, "users")).not.toContainText("email_address");
  await reopenAssistant(page);
  for (const finding of [renameEmail, largerPrice, addIndex]) {
    await expectState(page, finding, "open");
  }
  await adminPage.context().close();
});

/** Opens the closed panel, which has the AI tab still. */
async function reopenAssistant(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Toggle the right panel" }).click();
  await assistantTab(page).click();
}

test("AI-04.5 the rows of an open card follow the diagram, and Apply does what they say then", async ({
  page,
  request,
  browser,
  server,
}) => {
  await openReview(page, request, largerPrice);
  const adminPage = await openForAdmin(browser, server);
  await findingTitle(page, largerPrice.title).click();
  const line = findingCard(page, largerPrice.title).locator("[data-change-line]");
  await expect(line).toContainText(/integer.*bigint/);
  await changeDiagram(adminPage, {
    op: "column.update",
    id: "products.price_cents",
    set: { type: typeOf("smallint") },
  });
  await expect(line).toContainText(/smallint.*bigint/);
  await applyButton(page, largerPrice).click();
  await expectState(page, largerPrice, "done");
  await showWholeDiagram(adminPage);
  await expect(card(adminPage, "products")).toContainText("bigint");
  await adminPage.context().close();
});

test("AI-04.4 Apply waits until a long list of changes was shown whole", async ({
  page,
  request,
}) => {
  const manyTables = found(
    "Every product needs a table",
    ["products"],
    ...Array.from({ length: 60 }, (_, number): Operation => ({
      op: "note.add",
      note: { id: `new_note_${number}`, name: `Question ${number}`, content: "Which one?" },
    })),
  );
  await openReview(page, request, manyTables);
  await findingTitle(page, manyTables.title).click();
  await expect(applyButton(page, manyTables)).toBeDisabled();
  await expect(findingCard(page, manyTables.title)).toContainText(
    "Show all of the changes to apply them here",
  );
  const showMore = assistantPanel(page).getByRole("button", { name: /^Show \d+ more$/ });
  while ((await showMore.count()) > 0) {
    await showMore.click();
  }
  await expect(applyButton(page, manyTables)).toBeEnabled();
  await applyButton(page, manyTables).click();
  await expectState(page, manyTables, "done");
});

test("AI-04.4 the preview applies one card and several together as the editor does", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  await openAssistantPreview(page, "assistant-findings");
  const index = { title: "Orders are searched by date without an index" } as Finding;
  const price = { title: "Prices can become too large for their column" } as Finding;
  await expectState(page, index, "open");
  await findingTitle(page, index.title).click();
  await applyButton(page, index).click();
  await expectState(page, index, "done");
  await expect(findingBadge(page, "orders")).toHaveText("1");
  await page.keyboard.press("ControlOrMeta+z");
  await expectState(page, index, "open");

  await selectBox(page, index).check();
  await selectBox(page, price).check();
  await reviewSelected(page).click();
  await expectReview(page, suggestionReviewTitle);
  await applyChanges(page).click();
  await expectState(page, index, "done");
  await expectState(page, price, "done");
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await expectNoAxeViolationsInPanel(page, `cards that are done, ${colorScheme}`);
  }
});
