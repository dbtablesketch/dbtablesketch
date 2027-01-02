// Proposals without a mouse (PR-02.5, as VH-02.4), against the real binary: the list, the head, the review
// and its questions, where the focus is after each, what a screen reader hears of what arrives, and axe on
// the list and a review in both themes. The question before Apply without a live connection (PR-04.8) is
// asked in the editor and in the design preview.
import type { Locator, Page } from "@playwright/test";

import { AxeBuilder } from "../e2e/axe-builder";
import { previewChanges } from "../../src/lib/features/design-preview/preview-change-operations";
import {
  applyChanges,
  changeReview,
  expectReview,
  nextReviewStep,
  reviewList,
  reviewStep,
} from "../e2e/change-review-pages";
import { shareShopWithMember } from "./access-steps";
import { setUpThroughApi } from "./account-steps";
import { applyReview, expectStored, proposeWishlists, title } from "./applied-proposal-steps";
import { openOnlineShop } from "./diagram-steps";
import { refuseLiveConnections } from "./live-steps";
import {
  applyQuestion,
  expectOpenCount,
  makeProposingToken,
  openProposal,
  openProposalsPreview,
  openProposalsTab,
  proposalButton,
  proposalHead,
  proposalListTab,
  proposalRow,
  proposalRows,
  proposalsAddress,
  proposalsPanel,
  proposalsTab,
  reviewHeadButton,
  reviewOpenedProposal,
  sendProposal,
} from "./proposal-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const rowButton = (page: Page, rowTitle: string): Locator =>
  proposalRow(page, rowTitle).getByRole("button");
const rightPanelRegion = (page: Page): Locator =>
  page.locator('[data-editor-region="right-panel"]');
const announcement = (page: Page): Locator => page.locator("[data-proposals-announcement]");

const hasFocus = (target: Locator) =>
  target.evaluate((element) => element === document.activeElement);

/** Presses the key until the target has the focus, as somebody without a mouse gets there. */
async function pressUntilFocused(page: Page, key: string, target: Locator): Promise<void> {
  await expect(target).toBeVisible();
  for (let pressCount = 0; pressCount < 30 && !(await hasFocus(target)); pressCount += 1) {
    await page.keyboard.press(key);
  }
  await expect(target).toBeFocused();
}

const tabTo = (page: Page, target: Locator) => pressUntilFocused(page, "Tab", target);

async function expectAccessible(page: Page, selector: string, where: string): Promise<void> {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await expect(page.locator("html")).toHaveClass(
      colorScheme === "dark" ? /\bdark\b/ : /^(?!.*\bdark\b)/,
    );
    const { violations } = await new AxeBuilder({ page }).include(selector).analyze();
    expect(violations, `${where}, ${colorScheme}: ${JSON.stringify(violations, null, 2)}`).toEqual(
      [],
    );
  }
}

test("PR-02.5 the list is one Tab stop with the arrow keys, and a proposal is read, declined and reopened by keyboard", async ({
  page,
  request,
  server,
}) => {
  test.setTimeout(120_000);
  await shareShopWithMember(page, request, "edit");
  const token = await makeProposingToken(request);
  for (const rowTitle of ["First", "Second", "Third"]) {
    await sendProposal(server.origin, token, rowTitle);
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openOnlineShop(page);
  await openProposalsTab(page);
  await expect(proposalRows(page)).toHaveCount(3);
  await expect(rowButton(page, "Third")).toHaveAccessibleName(
    /^Third\s*Ada Admin, through the API · .+Open\s*· \d+ days left$/,
  );

  await pressUntilFocused(page, "F6", rightPanelRegion(page));
  await page.keyboard.press("Tab");
  await expect(proposalsTab(page)).toBeFocused();
  await tabTo(page, proposalListTab(page, "Open"));
  await page.keyboard.press("ArrowRight");
  await expect(proposalListTab(page, "Closed")).toBeFocused();
  await expect(proposalsPanel(page)).toContainText("No closed proposals.");
  await page.keyboard.press("ArrowLeft");
  await expect(proposalListTab(page, "Open")).toBeFocused();
  await tabTo(page, rowButton(page, "Third"));
  for (const [key, rowTitle] of [
    ["ArrowUp", "Third"],
    ["ArrowDown", "Second"],
    ["ArrowDown", "First"],
    ["ArrowDown", "First"],
    ["Home", "Third"],
    ["End", "First"],
    ["ArrowUp", "Second"],
  ] as const) {
    await page.keyboard.press(key);
    await expect(rowButton(page, rowTitle)).toBeFocused();
  }
  // The other rows are no stops of their own, and the list remembers where it was.
  await page.keyboard.press("Shift+Tab");
  for (const rowTitle of ["First", "Second", "Third"]) {
    await expect(rowButton(page, rowTitle)).not.toBeFocused();
  }
  await tabTo(page, rowButton(page, "Second"));

  await page.keyboard.press("Enter");
  await expect(proposalButton(page, "Back")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(rowButton(page, "Second")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(proposalButton(page, "Back")).toBeFocused();
  await tabTo(page, proposalButton(page, "Decline"));
  await page.keyboard.press("Enter");
  const question = page.getByRole("dialog", { name: "Decline this proposal?" });
  await expect(question).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(question).toHaveCount(0);
  await expect(proposalButton(page, "Decline")).toBeFocused();
  await page.keyboard.press("Enter");
  await tabTo(page, question.getByRole("textbox", { name: "Reason (optional)" }));
  await page.keyboard.type("Not now.");
  await tabTo(page, question.getByRole("button", { name: "Decline" }));
  await page.keyboard.press("Enter");
  await expect(question).toHaveCount(0);
  await expect(proposalHead(page)).toContainText("Not now.");
  await expect(proposalButton(page, "Back")).toBeFocused();
  await tabTo(page, proposalButton(page, "Reopen"));
  await page.keyboard.press("Enter");
  await expect(proposalHead(page)).toContainText("Open");
  await expect(proposalButton(page, "Back")).toBeFocused();
});

test("PR-02.5 the review opens, steps, asks, applies and closes by keyboard, and the focus is never lost", async ({
  page,
  request,
  server,
}) => {
  test.setTimeout(120_000);
  await shareShopWithMember(page, request, "edit");
  await proposeWishlists(request, server.origin);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openOnlineShop(page);
  await openProposalsTab(page);
  await tabTo(page, rowButton(page, title));
  await page.keyboard.press("Enter");
  await tabTo(page, proposalButton(page, "Review changes"));
  await page.keyboard.press("Enter");
  await expectReview(page, title);
  await expect(changeReview(page)).toBeFocused();
  await tabTo(page, nextReviewStep(page));
  await page.keyboard.press("Enter");
  await expect(reviewStep(page)).toContainText(/^\s*1 of \d+/);
  await expect(nextReviewStep(page)).toBeFocused();

  // F6 passes over the canvas, whose objects are Tab stops. The head stands before the list.
  await pressUntilFocused(page, "F6", reviewList(page));
  await pressUntilFocused(page, "Shift+Tab", reviewHeadButton(page, "Decline"));
  await page.keyboard.press("Enter");
  const question = page.getByRole("dialog", { name: "Decline this proposal?" });
  await expect(question).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(question).toHaveCount(0);
  await expect(reviewHeadButton(page, "Decline")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(changeReview(page)).toHaveCount(0);
  await expect(proposalButton(page, "Review changes")).toBeFocused();

  await page.keyboard.press("Enter");
  await expectReview(page, title);
  await tabTo(page, applyChanges(page));
  await page.keyboard.press("Enter");
  await expect(changeReview(page)).toHaveCount(0);
  await expectStored(page, true);
  await expect(proposalHead(page)).toContainText("Applied");
  await expect(proposalButton(page, "Review changes")).toBeFocused();
  await page.keyboard.press("ControlOrMeta+z");
  await expectStored(page, false);
});

test("PR-02.5 what is sent is announced once, and the focus stays in the list when its row goes", async ({
  page,
  request,
  server,
}) => {
  await shareShopWithMember(page, request, "edit");
  const token = await makeProposingToken(request);
  const firstId = await sendProposal(server.origin, token, "First");
  const secondId = await sendProposal(server.origin, token, "Second");
  await openOnlineShop(page);
  await openProposalsTab(page);
  await expect(proposalRows(page)).toHaveCount(2);
  await expect(announcement(page)).toHaveText("");
  await tabTo(page, rowButton(page, "Second"));

  await sendProposal(server.origin, token, "Third");
  await expect(announcement(page)).toHaveText("New proposal: Third");
  await expect(proposalRows(page)).toHaveCount(3);
  await expect(rowButton(page, "Second")).toBeFocused();

  const decline = async (proposalId: string) => {
    const declined = await request.post(`${proposalsAddress}/${proposalId}/decline`, {
      data: { reason: null },
    });
    expect(declined.status()).toBe(200);
  };
  await decline(secondId);
  await expect(proposalRows(page)).toHaveCount(2);
  await expect(rowButton(page, "First")).toBeFocused();
  await decline(firstId);
  await expect(proposalRows(page)).toHaveCount(1);
  await expect(rowButton(page, "Third")).toBeFocused();
  await expect(announcement(page)).toHaveText("New proposal: Third");
});

test("PR-02.5 axe finds nothing in the list, a proposal and its review in both themes", async ({
  page,
  request,
  server,
}) => {
  test.setTimeout(120_000);
  await shareShopWithMember(page, request, "edit");
  const token = await makeProposingToken(request);
  await sendProposal(server.origin, token, "Add the day of birth");
  await sendProposal(server.origin, token, title, previewChanges);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openOnlineShop(page);
  await openProposalsTab(page);
  await expect(proposalRows(page)).toHaveCount(2);
  const panel = '[data-editor-region="right-panel"]';
  await expectAccessible(page, panel, "the open proposals");
  await openProposal(page, title);
  await expectAccessible(page, panel, "an open proposal");
  await reviewOpenedProposal(page, title);
  await nextReviewStep(page).click();
  await expectAccessible(page, "[data-change-review]", "a review");
  await applyReview(page);
  await expect(proposalHead(page)).toContainText("Applied");
  await expectAccessible(page, panel, "an applied proposal");
  await proposalButton(page, "Back").click();
  await proposalListTab(page, "Closed").click();
  await expect(proposalRows(page)).toHaveCount(1);
  await expectAccessible(page, panel, "the closed proposals");
});

for (const { place, viewName, confirmName, isSavedFirst } of [
  { place: "editor", viewName: null, confirmName: "Apply", isSavedFirst: false },
  {
    place: "design preview",
    viewName: "proposals-without-live",
    confirmName: "Apply",
    isSavedFirst: false,
  },
  {
    place: "design preview with something unsaved",
    viewName: "proposals-without-live-unsaved",
    confirmName: "Save and apply",
    isSavedFirst: true,
  },
]) {
  test(`PR-02.5 PR-04.8 the question without a live connection works by keyboard, and axe finds nothing, in the ${place}`, async ({
    page,
    request,
    server,
  }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    if (viewName === null) {
      await shareShopWithMember(page, request, "edit");
      await proposeWishlists(request, server.origin);
      await refuseLiveConnections(page);
      await openOnlineShop(page);
      await openProposalsTab(page);
    } else {
      await setUpThroughApi(request);
      await openProposalsPreview(page, viewName);
    }
    await openProposal(page, title);
    await reviewOpenedProposal(page, title);
    await tabTo(page, applyChanges(page));
    await page.keyboard.press("Enter");
    await expect(applyQuestion(page)).toContainText(
      `restore the version "Before applying: ${title}" in History`,
    );
    const savedFirst = applyQuestion(page).getByText("not saved yet are saved first");
    await expect(savedFirst).toHaveCount(isSavedFirst ? 1 : 0);
    await expectAccessible(page, "[role=dialog]", "the question");
    await page.keyboard.press("Escape");
    await expect(applyQuestion(page)).toHaveCount(0);
    await expectReview(page, title);
    await expect(applyChanges(page)).toBeFocused();

    await page.keyboard.press("Enter");
    await tabTo(page, applyQuestion(page).getByRole("button", { name: confirmName, exact: true }));
    await page.keyboard.press("Enter");
    await expect(changeReview(page)).toHaveCount(0);
    await expect(proposalHead(page)).toContainText("Applied");
    await expect
      .poll(() => page.evaluate(() => document.activeElement !== document.body))
      .toBe(true);
    await expectOpenCount(page, viewName === null ? 0 : 2);
  });
}
