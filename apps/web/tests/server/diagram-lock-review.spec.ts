// Reviews of changes on a locked diagram (DM-12.7), against the real binary: a proposal is sent, read
// and declined, and Apply is off with the reason there, for what the assistant suggests and for the
// changes of an agent in the page too. The diagram is locked and unlocked while the review is open.
import type { Page } from "@playwright/test";

import { browserWithTools, callTool, expectTool } from "../e2e/agent-tools-pages";
import {
  applyChanges,
  changeReview,
  expectReview,
  reviewRefusal,
} from "../e2e/change-review-pages";
import { diagramIsLocked } from "../e2e/diagram-lock-pages";
import { answerField, openTakeToAi, questionField } from "../e2e/take-to-ai-pages";
import { shareShopWithMember } from "./access-steps";
import {
  askAssistant,
  openAgreedAssistant,
  setAssistant,
  suggest,
  suggestionReviewTitle,
  viewChanges,
  wishlistOperations,
} from "./assistant-steps";
import { isStoredLocked, setLockThroughApi } from "./diagram-lock-steps";
import { openOnlineShop, storedDocument } from "./diagram-steps";
import { startFakeAssistantProvider, type ModelTurn } from "./fake-assistant-provider";
import { followLiveConnection } from "./live-steps";
import {
  makeProposingToken,
  openProposal,
  openProposalsTab,
  reviewHead,
  reviewHeadButton,
  reviewOpenedProposal,
  sendProposal,
} from "./proposal-steps";
import { expect, test } from "./server-fixture";

test.use({ launchOptions: browserWithTools, viewport: { width: 1600, height: 1000 } });

test.beforeEach(async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await shareShopWithMember(page, request, "edit");
});

/** The shop, live, so the page hears of every lock. */
async function openLiveShop(page: Page): Promise<void> {
  const connection = await followLiveConnection(page);
  await openOnlineShop(page);
  await expect.poll(() => connection.hasJoined()).toBe(true);
}

async function expectApplyIsOff(page: Page): Promise<void> {
  await expect(reviewRefusal(page)).toContainText(diagramIsLocked);
  await expect(applyChanges(page)).toBeDisabled();
}

async function expectApplyIsOn(page: Page): Promise<void> {
  await expect(applyChanges(page)).toBeEnabled();
  await expect(reviewRefusal(page)).toHaveCount(0);
}

const storedTableNames = async (page: Page) =>
  (await storedDocument(page)).document.schema.tables.map(({ name }) => name);

test("DM-12.7 a proposal is sent to a locked diagram, read and declined, and applied only once it is unlocked", async ({
  page,
  request,
  server,
}) => {
  await setLockThroughApi(request, true);
  await openLiveShop(page);
  const token = await makeProposingToken(request);
  await sendProposal(server.origin, token, "Add the day of birth");
  await openProposalsTab(page);
  await openProposal(page, "Add the day of birth");
  await reviewOpenedProposal(page, "Add the day of birth");
  await expectApplyIsOff(page);

  await reviewHeadButton(page, "Decline").click();
  const question = page.getByRole("dialog", { name: "Decline this proposal?" });
  await question.getByRole("button", { name: "Decline", exact: true }).click();
  await expect(reviewHead(page)).toContainText("Declined");
  await reviewHeadButton(page, "Reopen").click();
  await expectApplyIsOff(page);
  expect(await isStoredLocked(page)).toBe(true);

  await setLockThroughApi(request, false);
  await expectApplyIsOn(page);
  await setLockThroughApi(request, true);
  await expectApplyIsOff(page);
  await setLockThroughApi(request, false);
  await expectApplyIsOn(page);
  await applyChanges(page).click();
  await expect(changeReview(page)).toHaveCount(0);
  await expect
    .poll(async () => {
      const { document } = await storedDocument(page);
      const users = document.schema.tables.find(({ id }) => id === "users");
      return users?.columns.map(({ name }) => name);
    })
    .toContain("born_on");
});

test("DM-12.7 what the assistant suggests is applied only once the diagram is unlocked", async ({
  page,
  request,
}) => {
  const turns: ModelTurn[] = [suggest(wishlistOperations), { text: "Done." }];
  const provider = await startFakeAssistantProvider(
    "openai_compatible",
    () => turns.shift() ?? { text: "Nothing more." },
  );
  try {
    await setAssistant(request, provider);
    await openLiveShop(page);
    await openAgreedAssistant(page);
    await askAssistant(page, "People ask for wishlists.");
    await viewChanges(page).click();
    await expectReview(page, suggestionReviewTitle);
    await expectApplyIsOn(page);
    await setLockThroughApi(request, true);
    await expectApplyIsOff(page);
    expect(await storedTableNames(page)).not.toContain("wishlists");
    await setLockThroughApi(request, false);
    await expectApplyIsOn(page);
    await applyChanges(page).click();
    await expect.poll(() => storedTableNames(page)).toContain("wishlists");
  } finally {
    await provider.close();
  }
});

test("DM-12.7 the changes of an agent in the page are applied only once the diagram is unlocked", async ({
  page,
  request,
}) => {
  await openLiveShop(page);
  await expectTool(page, "suggest_changes");
  await callTool(page, "suggest_changes", {
    title: "Drop coupons",
    patch: { ops: [{ op: "table.delete", id: "coupons" }] },
  });
  await expectReview(page, "Drop coupons");
  await expectApplyIsOn(page);
  await setLockThroughApi(request, true);
  await expectApplyIsOff(page);
  await setLockThroughApi(request, false);
  await expectApplyIsOn(page);
  await applyChanges(page).click();
  await expect.poll(() => storedTableNames(page)).not.toContain("coupons");
});

test("DM-12.7 on a locked diagram Take to your AI has no place for an answer", async ({
  page,
  request,
}) => {
  await setLockThroughApi(request, true);
  await openLiveShop(page);
  await openTakeToAi(page);
  await expect(questionField(page)).toBeVisible();
  await expect(answerField(page)).toHaveCount(0);
});
